import { ConflictException, Injectable } from "@nestjs/common";
import { isPrismaErrorCode, rethrowPrismaAsHttpException } from "../common/prisma/prisma-error.js";
import { type OrderCanceller, OrderStatus, type Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { withSpan } from "../telemetry/telemetry.js";
import { ORDER_INCLUDE, type OrderWithRelations } from "./orders.mapper.js";
import type { CreateOrderInput } from "./orders.schema.js";

export interface CreateOrderRepoInput {
  userId: string;
  customerName: string;
  customerPhone: string;
  clientRequestId: string;
  items: CreateOrderInput["items"];
}

export interface CancelOrderRepoInput {
  orderId: string;
  expectedStatus: OrderStatus;
  actorId: string;
  cancelledBy: OrderCanceller;
  reason: string;
  refundedAt: Date | null;
}

const STALE_ORDER = "O pedido mudou. Atualize a página e tente novamente.";

/** O telefone é gravado só com dígitos, então "(11) 9123" também precisa encontrar. */
function customerSearch(search: string): Prisma.OrderWhereInput[] {
  const byName: Prisma.OrderWhereInput = {
    customerName: { contains: search, mode: "insensitive" },
  };
  const digits = search.replace(/\D/g, "");
  // Com letras, é um nome: os dígitos soltos não devem casar com telefones.
  return digits && !/\p{L}/u.test(search)
    ? [byName, { customerPhone: { contains: digits } }]
    : [byName];
}

@Injectable()
export class OrdersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByClientRequestId(
    userId: string,
    clientRequestId: string,
  ): Promise<OrderWithRelations | null> {
    return withSpan(
      "orders.repository.findByClientRequestId",
      { "db.system": "postgresql" },
      async () =>
        this.prisma.order.findUnique({
          where: { userId_clientRequestId: { userId, clientRequestId } },
          include: ORDER_INCLUDE,
        }),
    );
  }

  /** `userId` restringe a busca ao dono do pedido. */
  async findById(id: string, userId?: string): Promise<OrderWithRelations | null> {
    return withSpan("orders.repository.findById", { "db.system": "postgresql" }, async () =>
      this.prisma.order.findFirst({
        where: { id, ...(userId ? { userId } : {}) },
        include: ORDER_INCLUDE,
      }),
    );
  }

  async findManyPaginated(params: {
    page: number;
    pageSize: number;
    userId?: string;
    status?: OrderStatus;
    search?: string;
    number?: number;
  }): Promise<{ items: OrderWithRelations[]; total: number }> {
    const where: Prisma.OrderWhereInput = {
      ...(params.userId ? { userId: params.userId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.number !== undefined ? { number: params.number } : {}),
      ...(params.search ? { OR: customerSearch(params.search) } : {}),
    };
    return withSpan(
      "orders.repository.findManyPaginated",
      { "db.system": "postgresql" },
      async () => {
        const [items, total] = await Promise.all([
          this.prisma.order.findMany({
            where,
            include: ORDER_INCLUDE,
            orderBy: { createdAt: "desc" },
            skip: (params.page - 1) * params.pageSize,
            take: params.pageSize,
          }),
          this.prisma.order.count({ where }),
        ]);
        return { items, total };
      },
    );
  }

  /** Reserva o estoque e grava o pedido na mesma transação: se um item falhar, nada é gravado. */
  async createWithReservation(input: CreateOrderRepoInput): Promise<OrderWithRelations> {
    return withSpan("orders.repository.create", { "db.system": "postgresql" }, async () => {
      // Ordem fixa por id para dois pedidos não travarem um ao outro.
      const lines = [...input.items].sort((a, b) => a.productSizeId.localeCompare(b.productSizeId));

      try {
        return await this.prisma.$transaction(async (tx) => {
          const items: Prisma.OrderItemUncheckedCreateWithoutOrderInput[] = [];
          for (const line of lines) {
            items.push(await this.reserve(tx, line));
          }

          // O que foi pedido sai do carrinho salvo.
          await tx.cartItem.deleteMany({
            where: {
              userId: input.userId,
              productSizeId: { in: lines.map((line) => line.productSizeId) },
            },
          });

          // Quem comprou não precisa mais aparecer na lista de interesse.
          await tx.wishlistItem.deleteMany({
            where: {
              userId: input.userId,
              productSizeId: { in: lines.map((line) => line.productSizeId) },
            },
          });

          return tx.order.create({
            data: {
              userId: input.userId,
              customerName: input.customerName,
              customerPhone: input.customerPhone,
              clientRequestId: input.clientRequestId,
              totalCents: items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0),
              items: { create: items },
              events: {
                create: { toStatus: OrderStatus.AWAITING_VALIDATION, actorId: input.userId },
              },
            },
            include: ORDER_INCLUDE,
          });
        });
      } catch (error) {
        // Dois envios simultâneos do mesmo pedido: o segundo devolve o que o primeiro gravou.
        if (isPrismaErrorCode(error, "P2002")) {
          const existing = await this.findByClientRequestId(input.userId, input.clientRequestId);
          if (existing) return existing;
        }
        rethrowPrismaAsHttpException(error, "pedido");
      }
    });
  }

  /**
   * Confere e baixa o estoque no mesmo comando. Em disputa pela mesma linha, o PostgreSQL
   * reavalia a condição depois que a outra transação termina.
   */
  private async reserve(
    tx: Prisma.TransactionClient,
    line: CreateOrderInput["items"][number],
  ): Promise<Prisma.OrderItemUncheckedCreateWithoutOrderInput> {
    const reserved = await tx.$executeRaw`
      UPDATE product_sizes AS s
         SET stock_quantity = s.stock_quantity - ${line.quantity}::int,
             updated_at = (now() AT TIME ZONE 'UTC')
        FROM products AS p
       WHERE s.id = ${line.productSizeId}::uuid
         AND p.id = s.product_id
         AND s.stock_quantity >= ${line.quantity}::int
         AND s.active AND s.deleted_at IS NULL
         AND p.active AND p.deleted_at IS NULL`;

    const productSize = await tx.productSize.findUnique({
      where: { id: line.productSizeId },
      include: { product: { include: { images: { orderBy: { position: "asc" }, take: 1 } } } },
    });

    if (reserved === 0 || !productSize) {
      const label = productSize
        ? `“${productSize.product.name}” (${productSize.size})`
        : "Um dos itens";
      throw new ConflictException(
        `${label} não está mais disponível na quantidade pedida. Revise o carrinho.`,
      );
    }

    const { product } = productSize;
    if (product.priceCents !== line.unitPriceCents) {
      throw new ConflictException(
        `O preço de “${product.name}” mudou. Remova o item e adicione de novo para continuar.`,
      );
    }

    return {
      productSizeId: productSize.id,
      productName: product.name,
      size: productSize.size,
      unitPriceCents: product.priceCents,
      quantity: line.quantity,
      imageUrl: product.images[0]?.url ?? null,
      imageAlt: product.images[0]?.alt ?? null,
    };
  }

  /** Só avança se o status ainda for o esperado. */
  async advance(input: {
    orderId: string;
    expectedStatus: OrderStatus;
    nextStatus: OrderStatus;
    actorId: string;
  }): Promise<OrderWithRelations> {
    return withSpan("orders.repository.advance", { "db.system": "postgresql" }, async () =>
      this.prisma.$transaction(async (tx) => {
        const changed = await tx.order.updateMany({
          where: { id: input.orderId, status: input.expectedStatus },
          data: {
            status: input.nextStatus,
            ...(input.nextStatus === OrderStatus.PAYMENT_CONFIRMED ? { paidAt: new Date() } : {}),
          },
        });
        if (changed.count === 0) {
          throw new ConflictException(STALE_ORDER);
        }
        await tx.orderStatusEvent.create({
          data: {
            orderId: input.orderId,
            fromStatus: input.expectedStatus,
            toStatus: input.nextStatus,
            actorId: input.actorId,
          },
        });
        return tx.order.findUniqueOrThrow({
          where: { id: input.orderId },
          include: ORDER_INCLUDE,
        });
      }),
    );
  }

  /** Cancela e devolve o estoque. O status muda primeiro, então só há uma devolução. */
  async cancel(input: CancelOrderRepoInput): Promise<OrderWithRelations> {
    return withSpan("orders.repository.cancel", { "db.system": "postgresql" }, async () =>
      this.prisma.$transaction(async (tx) => {
        const changed = await tx.order.updateMany({
          where: { id: input.orderId, status: input.expectedStatus },
          data: {
            status: OrderStatus.CANCELLED,
            cancelledAt: new Date(),
            cancelledBy: input.cancelledBy,
            cancelReason: input.reason,
            refundedAt: input.refundedAt,
          },
        });
        if (changed.count === 0) {
          throw new ConflictException(STALE_ORDER);
        }

        const items = await tx.orderItem.findMany({
          where: { orderId: input.orderId },
          orderBy: { productSizeId: "asc" },
        });
        for (const item of items) {
          await tx.productSize.update({
            where: { id: item.productSizeId },
            data: { stockQuantity: { increment: item.quantity } },
          });
        }

        await tx.orderStatusEvent.create({
          data: {
            orderId: input.orderId,
            fromStatus: input.expectedStatus,
            toStatus: OrderStatus.CANCELLED,
            actorId: input.actorId,
          },
        });
        return tx.order.findUniqueOrThrow({
          where: { id: input.orderId },
          include: ORDER_INCLUDE,
        });
      }),
    );
  }
}
