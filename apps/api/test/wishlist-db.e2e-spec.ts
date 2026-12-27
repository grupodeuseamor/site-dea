import { randomUUID } from "node:crypto";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { issueAccessToken } from "../src/auth/auth.tokens.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { ProductsRepository } from "../src/products/products.repository.js";
import { resetTestDatabase } from "./helpers/test-db.js";

const runDbE2e = process.env.RUN_DB_E2E === "true";

describe.skipIf(!runDbE2e)("Lista de interesse (e2e com PostgreSQL real)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let products: ProductsRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api", { exclude: ["health/{*path}", "metrics"] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    await app.init();
    prisma = app.get(PrismaService);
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

  async function cookieFor(userId: string) {
    const token = await issueAccessToken({
      userId,
      sessionId: randomUUID(),
      secret: process.env.AUTH_SECRET ?? "",
      ttlSeconds: 3600,
    });
    return `dea_access=${token}`;
  }

  async function seed() {
    const customer = await prisma.user.create({
      data: {
        name: "Maria",
        phone: "11912345678",
        oauthAccounts: {
          create: { provider: "GOOGLE", providerAccountId: "1", email: "maria@example.com" },
        },
      },
    });
    const admin = await prisma.user.create({ data: { name: "Admin", role: "ADMIN" } });
    const product = await products.create({
      name: "Camiseta",
      slug: "camiseta",
      description: "Camiseta do grupo",
      priceCents: 6500,
      active: true,
      sizes: [
        { size: "M", stockQuantity: 0, active: true },
        { size: "G", stockQuantity: 5, active: true },
      ],
      images: [],
      tagIds: [],
    });
    const idOf = (size: string) => product.sizes.find((item) => item.size === size)?.id ?? "";
    return {
      m: idOf("M"),
      g: idOf("G"),
      customer: await cookieFor(customer.id),
      admin: await cookieFor(admin.id),
    };
  }

  it("exige login e restringe a procura ao admin", async () => {
    const { customer } = await seed();
    const server = app.getHttpServer();
    await request(server).get("/api/v1/wishlist").expect(401);
    await request(server).get("/api/v1/admin/wishlist").set("Cookie", customer).expect(403);
  });

  it("marca só esgotados, mostra ao admin e apaga quando vira pedido", async () => {
    const { m, g, customer, admin } = await seed();
    const server = app.getHttpServer();
    const mark = (id: string, quantity: number) =>
      request(server)
        .put(`/api/v1/wishlist/items/${id}`)
        .set("Cookie", customer)
        .send({ quantity });
    const demand = async () =>
      (await request(server).get("/api/v1/admin/wishlist").set("Cookie", admin).expect(200)).body
        .products;

    await mark(g, 1).expect(409);
    await mark(m, 0).expect(400);
    await mark(m, 1).expect(200);
    // Marcar de novo altera a quantidade, sem duplicar.
    const marked = await mark(m, 3).expect(200);
    expect(marked.body.items).toMatchObject([{ productSizeId: m, quantity: 3, available: false }]);

    const [product] = await demand();
    expect(product).toMatchObject({ totalQuantity: 3, totalPeople: 1 });
    expect(product.sizes[0].people[0]).toMatchObject({
      name: "Maria",
      phone: "11912345678",
      emails: ["maria@example.com"],
    });

    await prisma.productSize.update({ where: { id: m }, data: { stockQuantity: 4 } });
    expect(await demand()).toEqual([]);
    const back = await request(server).get("/api/v1/wishlist").set("Cookie", customer).expect(200);
    expect(back.body.items[0].available).toBe(true);

    await request(server)
      .post("/api/v1/orders")
      .set("Cookie", customer)
      .send({
        clientRequestId: "01970000-0000-4000-8000-000000000002",
        items: [{ productSizeId: m, quantity: 1, unitPriceCents: 6500 }],
      })
      .expect(201);
    expect(await prisma.wishlistItem.count()).toBe(0);
  });
});
