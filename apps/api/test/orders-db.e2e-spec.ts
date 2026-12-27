import { randomUUID } from "node:crypto";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { issueAccessToken } from "../src/auth/auth.tokens.js";
import { OrderCanceller, OrderStatus, UserRole } from "../src/generated/prisma/client.js";
import { OrdersRepository } from "../src/orders/orders.repository.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { ProductsRepository } from "../src/products/products.repository.js";
import { resetTestDatabase } from "./helpers/test-db.js";

const runDbE2e = process.env.RUN_DB_E2E === "true";

describe.skipIf(!runDbE2e)("Pedidos (e2e com PostgreSQL real)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let orders: OrdersRepository;
  let products: ProductsRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api", { exclude: ["health/{*path}", "metrics"] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    await app.init();
    prisma = app.get(PrismaService);
    orders = app.get(OrdersRepository);
    products = app.get(ProductsRepository);
  });

  afterAll(async () => {
    if (app) {
      await resetTestDatabase(prisma);
      await app.close();
    }
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
  });

  async function seed(stockQuantity: number) {
    const user = await prisma.user.create({ data: { name: "Maria", phone: "11912345678" } });
    const product = await products.create({
      name: "Camiseta",
      slug: "camiseta",
      description: "Camiseta do grupo",
      priceCents: 6500,
      active: true,
      sizes: [{ size: "M", stockQuantity, active: true }],
      images: [],
      tagIds: [],
    });
    const productSizeId = product.sizes[0]?.id ?? "";
    return { user, product, productSizeId };
  }

  function place(userId: string, productSizeId: string, quantity = 1, unitPriceCents = 6500) {
    return orders.createWithReservation({
      userId,
      customerName: "Maria",
      customerPhone: "11912345678",
      clientRequestId: randomUUID(),
      items: [{ productSizeId, quantity, unitPriceCents }],
    });
  }

  async function stockOf(id: string) {
    const size = await prisma.productSize.findUniqueOrThrow({ where: { id } });
    return size.stockQuantity;
  }

  it("vende a última unidade uma única vez, mesmo com pedidos simultâneos", async () => {
    const { user, productSizeId } = await seed(1);
    const results = await Promise.allSettled([
      place(user.id, productSizeId),
      place(user.id, productSizeId),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(productSizeId)).toBe(0);
    expect(await prisma.order.count()).toBe(1);
  });

  it("não grava nada quando o preço mudou", async () => {
    const { user, productSizeId } = await seed(3);
    await expect(place(user.id, productSizeId, 2, 100)).rejects.toThrow(/preço/);
    expect(await stockOf(productSizeId)).toBe(3);
    expect(await prisma.order.count()).toBe(0);
  });

  it("devolve o estoque uma única vez no cancelamento", async () => {
    const { user, productSizeId } = await seed(5);
    const order = await place(user.id, productSizeId, 2);
    expect(await stockOf(productSizeId)).toBe(3);

    const cancel = () =>
      orders.cancel({
        orderId: order.id,
        expectedStatus: OrderStatus.AWAITING_VALIDATION,
        actorId: user.id,
        cancelledBy: OrderCanceller.CUSTOMER,
        reason: "desisti",
        refundedAt: null,
      });
    const results = await Promise.allSettled([cancel(), cancel()]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(productSizeId)).toBe(5);
  });

  it("preserva a reserva quando o produto é salvo com o estoque antigo na tela", async () => {
    const { user, product, productSizeId } = await seed(5);
    await place(user.id, productSizeId, 2);

    const save = (stockQuantity: number, previousStockQuantity: number) =>
      products.saveFull(product.id, {
        name: product.name,
        slug: product.slug,
        description: product.description,
        priceCents: product.priceCents,
        active: true,
        sizes: [{ size: "M", stockQuantity, previousStockQuantity, active: true }],
        images: [],
        tagIds: [],
      });

    await save(5, 5);
    expect(await stockOf(productSizeId)).toBe(3);
    await save(9, 5);
    expect(await stockOf(productSizeId)).toBe(7);
    await expect(save(0, 9)).rejects.toThrow(/estoque mudou/);
    expect(await stockOf(productSizeId)).toBe(7);
  });

  it("filtra os pedidos por nome, telefone, número e etapa", async () => {
    const { user, productSizeId } = await seed(3);
    const order = await place(user.id, productSizeId);

    const count = async (filters: { search?: string; number?: number; status?: OrderStatus }) =>
      (await orders.findManyPaginated({ page: 1, pageSize: 20, ...filters })).total;

    expect(await count({ search: "mar" })).toBe(1);
    expect(await count({ search: "(11) 91234" })).toBe(1);
    expect(await count({ search: "João 11" })).toBe(0);
    expect(await count({ number: order.number })).toBe(1);
    expect(await count({ number: order.number + 1 })).toBe(0);
    expect(await count({ search: "mar", status: OrderStatus.DELIVERED })).toBe(0);
  });

  async function cookieFor(userId: string) {
    const token = await issueAccessToken({
      userId,
      sessionId: randomUUID(),
      secret: process.env.AUTH_SECRET ?? "",
      ttlSeconds: 3600,
    });
    return `dea_access=${token}`;
  }

  it("percorre o fluxo pelas rotas HTTP, com permissões", async () => {
    const { user, productSizeId } = await seed(3);
    const other = await prisma.user.create({ data: { name: "Ana" } });
    const admin = await prisma.user.create({ data: { name: "Servo", role: UserRole.ADMIN } });
    const customer = await cookieFor(user.id);
    const stranger = await cookieFor(other.id);
    const staff = await cookieFor(admin.id);
    const http = request(app.getHttpServer());
    const body = {
      clientRequestId: randomUUID(),
      items: [{ productSizeId, quantity: 1, unitPriceCents: 6500 }],
    };

    await http.post("/api/v1/orders").send(body).expect(401);
    await http.post("/api/v1/orders").set("Cookie", stranger).send(body).expect(400);
    const created = await http.post("/api/v1/orders").set("Cookie", customer).send(body);
    expect(created.status).toBe(201);
    const repeated = await http.post("/api/v1/orders").set("Cookie", customer).send(body);
    expect(repeated.body.id).toBe(created.body.id);
    expect(await stockOf(productSizeId)).toBe(2);

    const path = `/api/v1/orders/${created.body.id}`;
    const adminPath = `/api/v1/admin/orders/${created.body.id}`;
    await http.get(path).set("Cookie", stranger).expect(404);
    await http.get("/api/v1/admin/orders").set("Cookie", customer).expect(403);
    const listed = await http
      .get("/api/v1/admin/orders?status=AWAITING_VALIDATION")
      .set("Cookie", staff)
      .expect(200);
    expect(listed.body.items[0]).toMatchObject({ customerPhone: "11912345678" });

    for (const expectedStatus of ["AWAITING_VALIDATION", "AWAITING_PAYMENT"]) {
      await http
        .post(`${adminPath}/advance`)
        .set("Cookie", staff)
        .send({ expectedStatus })
        .expect(200);
    }
    // Pago: o cliente não cancela e o admin precisa informar o estorno.
    await http
      .post(`${path}/cancel`)
      .set("Cookie", customer)
      .send({ reason: "desisti" })
      .expect(409);
    const cancel = { expectedStatus: "PAYMENT_CONFIRMED", reason: "sem estoque" };
    await http.post(`${adminPath}/cancel`).set("Cookie", staff).send(cancel).expect(400);
    const cancelled = await http
      .post(`${adminPath}/cancel`)
      .set("Cookie", staff)
      .send({ ...cancel, refundedAt: new Date().toISOString() })
      .expect(200);
    expect(cancelled.body.status).toBe("CANCELLED");
    expect(cancelled.body.events).toHaveLength(4);
    expect(await stockOf(productSizeId)).toBe(3);
  });
});
