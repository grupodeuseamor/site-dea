import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import type { UserWithOAuthAccounts } from "../auth/auth.repository.js";
import {
  buildPaginatedResponse,
  type PaginatedResponse,
} from "../common/pagination/pagination.schema.js";
import { OrderCanceller } from "../generated/prisma/client.js";
import { traceOrderOperation } from "../telemetry/order-metrics.js";
import { toAdminOrderResponse, toOrderResponse } from "./orders.mapper.js";
import { OrdersRepository } from "./orders.repository.js";
import type {
  AdminAdvanceOrderInput,
  AdminCancelOrderInput,
  AdminOrderResponse,
  CancelOrderInput,
  CreateOrderInput,
  ListAdminOrdersQuery,
  ListOrdersQuery,
  OrderResponse,
} from "./orders.schema.js";
import { canAdminCancel, canCustomerCancel, nextStatus } from "./orders.status.js";

/** Folga para o relógio do navegador do admin. */
const CLOCK_SKEW_MS = 5 * 60_000;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(private readonly ordersRepository: OrdersRepository) {}

  async create(user: UserWithOAuthAccounts, input: CreateOrderInput): Promise<OrderResponse> {
    return traceOrderOperation("create", "orders.service.create", async () => {
      const existing = await this.ordersRepository.findByClientRequestId(
        user.id,
        input.clientRequestId,
      );
      if (existing) {
        return toOrderResponse(existing);
      }
      if (!user.phone) {
        throw new BadRequestException("Informe um telefone no perfil antes de confirmar o pedido.");
      }

      const created = await this.ordersRepository.createWithReservation({
        userId: user.id,
        customerName: user.name,
        customerPhone: user.phone,
        clientRequestId: input.clientRequestId,
        items: input.items,
      });
      this.logger.log({ orderId: created.id, itemsCount: created.items.length }, "Pedido criado");
      return toOrderResponse(created);
    });
  }

  async listOwn(userId: string, query: ListOrdersQuery): Promise<PaginatedResponse<OrderResponse>> {
    return traceOrderOperation("list", "orders.service.listOwn", async () => {
      const { items, total } = await this.ordersRepository.findManyPaginated({
        ...query,
        userId,
      });
      return buildPaginatedResponse(items.map(toOrderResponse), query.page, query.pageSize, total);
    });
  }

  async getOwn(userId: string, orderId: string): Promise<OrderResponse> {
    return traceOrderOperation("get", "orders.service.getOwn", async () =>
      toOrderResponse(await this.findOrFail(orderId, userId)),
    );
  }

  async cancelOwn(
    userId: string,
    orderId: string,
    input: CancelOrderInput,
  ): Promise<OrderResponse> {
    return traceOrderOperation("cancel", "orders.service.cancelOwn", async () => {
      const order = await this.findOrFail(orderId, userId);
      if (!canCustomerCancel(order.status)) {
        throw new ConflictException(
          "Este pedido não pode mais ser cancelado por aqui. Fale com a equipe do DÉA.",
        );
      }
      const cancelled = await this.ordersRepository.cancel({
        orderId,
        expectedStatus: order.status,
        actorId: userId,
        cancelledBy: OrderCanceller.CUSTOMER,
        reason: input.reason,
        refundedAt: null,
      });
      this.logger.log({ orderId }, "Pedido cancelado pelo cliente");
      return toOrderResponse(cancelled);
    });
  }

  async listAdmin(query: ListAdminOrdersQuery): Promise<PaginatedResponse<AdminOrderResponse>> {
    return traceOrderOperation("list", "orders.service.listAdmin", async () => {
      const { items, total } = await this.ordersRepository.findManyPaginated(query);
      return buildPaginatedResponse(
        items.map(toAdminOrderResponse),
        query.page,
        query.pageSize,
        total,
      );
    });
  }

  async getAdmin(orderId: string): Promise<AdminOrderResponse> {
    return traceOrderOperation("get", "orders.service.getAdmin", async () =>
      toAdminOrderResponse(await this.findOrFail(orderId)),
    );
  }

  async advance(
    adminId: string,
    orderId: string,
    input: AdminAdvanceOrderInput,
  ): Promise<AdminOrderResponse> {
    return traceOrderOperation("advance", "orders.service.advance", async () => {
      await this.findOrFail(orderId);
      const next = nextStatus(input.expectedStatus);
      if (!next) {
        throw new ConflictException("Este pedido não tem próximo status.");
      }
      const updated = await this.ordersRepository.advance({
        orderId,
        expectedStatus: input.expectedStatus,
        nextStatus: next,
        actorId: adminId,
      });
      this.logger.log({ orderId, status: next }, "Status do pedido alterado");
      return toAdminOrderResponse(updated);
    });
  }

  async cancelAdmin(
    adminId: string,
    orderId: string,
    input: AdminCancelOrderInput,
  ): Promise<AdminOrderResponse> {
    return traceOrderOperation("cancel", "orders.service.cancelAdmin", async () => {
      const order = await this.findOrFail(orderId);
      if (order.status !== input.expectedStatus) {
        throw new ConflictException("O pedido mudou. Atualize a página e tente novamente.");
      }
      if (!canAdminCancel(order.status)) {
        throw new ConflictException("Este pedido não pode mais ser cancelado.");
      }

      const cancelled = await this.ordersRepository.cancel({
        orderId,
        expectedStatus: order.status,
        actorId: adminId,
        cancelledBy: OrderCanceller.ADMIN,
        reason: input.reason,
        refundedAt: this.parseRefund(order.paidAt, input.refundedAt),
      });
      this.logger.log({ orderId }, "Pedido cancelado pelo admin");
      return toAdminOrderResponse(cancelled);
    });
  }

  /** Pedido pago exige data e hora do estorno; pedido não pago não aceita. */
  private parseRefund(paidAt: Date | null, value: string | undefined): Date | null {
    if (!paidAt) {
      if (value) {
        throw new BadRequestException("Este pedido não foi pago: não há estorno a registrar.");
      }
      return null;
    }
    if (!value) {
      throw new BadRequestException("Informe a data e a hora do estorno do pagamento.");
    }
    const refundedAt = new Date(value);
    // O campo da tela só tem precisão de minutos.
    const paidMinute = Math.floor(paidAt.getTime() / 60_000) * 60_000;
    if (refundedAt.getTime() < paidMinute) {
      throw new BadRequestException("O estorno não pode ser anterior ao pagamento.");
    }
    if (refundedAt.getTime() > Date.now() + CLOCK_SKEW_MS) {
      throw new BadRequestException("A data do estorno não pode estar no futuro.");
    }
    return refundedAt;
  }

  private async findOrFail(orderId: string, userId?: string) {
    const order = await this.ordersRepository.findById(orderId, userId);
    if (!order) {
      throw new NotFoundException("Pedido não encontrado.");
    }
    return order;
  }
}
