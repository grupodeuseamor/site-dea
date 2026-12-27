import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { UserWithOAuthAccounts } from "../auth/auth.repository.js";
import { OrderStatus } from "../generated/prisma/client.js";
import type { OrderWithRelations } from "./orders.mapper.js";
import type { OrdersRepository } from "./orders.repository.js";
import { OrdersService } from "./orders.service.js";

const PAID_AT = new Date("2026-12-20T15:30:45.000Z");

function order(overrides: Partial<OrderWithRelations> = {}): OrderWithRelations {
  return {
    id: "order-1",
    number: 1,
    userId: "user-1",
    status: OrderStatus.AWAITING_VALIDATION,
    totalCents: 6500,
    customerName: "Maria",
    customerPhone: "11912345678",
    clientRequestId: "request-1",
    paidAt: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    refundedAt: null,
    createdAt: new Date("2026-12-19T12:00:00.000Z"),
    updatedAt: new Date("2026-12-19T12:00:00.000Z"),
    items: [],
    events: [],
    ...overrides,
  };
}

function setup(current: OrderWithRelations | null = order()) {
  const repository = {
    findById: vi.fn().mockResolvedValue(current),
    findByClientRequestId: vi.fn().mockResolvedValue(null),
    createWithReservation: vi.fn().mockResolvedValue(order()),
    advance: vi.fn().mockResolvedValue(order({ status: OrderStatus.AWAITING_PAYMENT })),
    cancel: vi.fn().mockResolvedValue(order({ status: OrderStatus.CANCELLED })),
  };
  const service = new OrdersService(repository as unknown as OrdersRepository);
  return { repository, service };
}

const user = { id: "user-1", name: "Maria", phone: "11912345678" } as UserWithOAuthAccounts;
const input = {
  clientRequestId: "request-1",
  items: [{ productSizeId: "size-1", quantity: 1, unitPriceCents: 6500 }],
};

describe("OrdersService", () => {
  it("exige telefone para criar o pedido", async () => {
    const { service, repository } = setup();
    await expect(service.create({ ...user, phone: null }, input)).rejects.toThrow(
      BadRequestException,
    );
    expect(repository.createWithReservation).not.toHaveBeenCalled();
  });

  it("devolve o pedido já criado quando o envio se repete", async () => {
    const { service, repository } = setup();
    repository.findByClientRequestId.mockResolvedValue(order({ number: 7 }));
    await expect(service.create(user, input)).resolves.toMatchObject({ number: 7 });
    expect(repository.createWithReservation).not.toHaveBeenCalled();
  });

  it("responde 404 para pedido de outra pessoa", async () => {
    const { service, repository } = setup(null);
    await expect(service.getOwn("user-2", "order-1")).rejects.toThrow(NotFoundException);
    expect(repository.findById).toHaveBeenCalledWith("order-1", "user-2");
  });

  it("impede o cliente de cancelar depois do pagamento", async () => {
    const { service, repository } = setup(order({ status: OrderStatus.PAYMENT_CONFIRMED }));
    await expect(service.cancelOwn("user-1", "order-1", { reason: "desisti" })).rejects.toThrow(
      ConflictException,
    );
    expect(repository.cancel).not.toHaveBeenCalled();
  });

  it("avança um passo por vez", async () => {
    const { service, repository } = setup();
    await service.advance("admin-1", "order-1", {
      expectedStatus: OrderStatus.AWAITING_VALIDATION,
    });
    expect(repository.advance).toHaveBeenCalledWith(
      expect.objectContaining({ nextStatus: OrderStatus.AWAITING_PAYMENT }),
    );
    await expect(
      service.advance("admin-1", "order-1", { expectedStatus: OrderStatus.DELIVERED }),
    ).rejects.toThrow(ConflictException);
  });

  it.each([
    ["sem a data do estorno", undefined],
    ["com estorno anterior ao pagamento", "2026-12-19T10:00:00.000Z"],
    ["com estorno no futuro", "2999-01-01T00:00:00.000Z"],
  ])("recusa o cancelamento de pedido pago %s", async (_label, refundedAt) => {
    const { service, repository } = setup(
      order({ status: OrderStatus.PREPARING, paidAt: PAID_AT }),
    );
    await expect(
      service.cancelAdmin("admin-1", "order-1", {
        expectedStatus: OrderStatus.PREPARING,
        reason: "sem estoque",
        refundedAt,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(repository.cancel).not.toHaveBeenCalled();
  });

  it("aceita estorno no mesmo minuto do pagamento", async () => {
    const { service, repository } = setup(
      order({ status: OrderStatus.PREPARING, paidAt: PAID_AT }),
    );
    await service.cancelAdmin("admin-1", "order-1", {
      expectedStatus: OrderStatus.PREPARING,
      reason: "sem estoque",
      refundedAt: "2026-12-20T15:30:00.000Z",
    });
    expect(repository.cancel).toHaveBeenCalledOnce();
  });

  it("não deixa o admin cancelar pedido entregue", async () => {
    const { service } = setup(order({ status: OrderStatus.DELIVERED }));
    await expect(
      service.cancelAdmin("admin-1", "order-1", {
        expectedStatus: OrderStatus.DELIVERED,
        reason: "sem estoque",
      }),
    ).rejects.toThrow(ConflictException);
  });
});
