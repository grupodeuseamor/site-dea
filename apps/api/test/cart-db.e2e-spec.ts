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

describe.skipIf(!runDbE2e)("Carrinho (e2e com PostgreSQL real)", () => {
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

  async function seed() {
    const user = await prisma.user.create({ data: { name: "Maria", phone: "11912345678" } });
    const product = await products.create({
      name: "Camiseta",
      slug: "camiseta",
      description: "Camiseta do grupo",
      priceCents: 6500,
      active: true,
      sizes: [
        { size: "M", stockQuantity: 3, active: true },
        { size: "G", stockQuantity: 5, active: true },
      ],
      images: [],
      tagIds: [],
    });
    const idOf = (size: string) => product.sizes.find((item) => item.size === size)?.id ?? "";
    const token = await issueAccessToken({
      userId: user.id,
      sessionId: randomUUID(),
      secret: process.env.AUTH_SECRET ?? "",
      ttlSeconds: 3600,
    });
    return { m: idOf("M"), g: idOf("G"), cookie: `dea_access=${token}` };
  }

  const quantities = (items: Array<{ productSizeId: string; quantity: number }>) =>
    Object.fromEntries(items.map((item) => [item.productSizeId, item.quantity]));

  it("exige login", async () => {
    await request(app.getHttpServer()).get("/api/v1/cart").expect(401);
  });

  it("mescla pela maior quantidade, limita ao estoque e esvazia ao virar pedido", async () => {
    const { m, g, cookie } = await seed();
    const server = app.getHttpServer();

    const first = await request(server)
      .put(`/api/v1/cart/items/${m}`)
      .set("Cookie", cookie)
      .send({ quantity: 2 })
      .expect(200);
    expect(quantities(first.body.items)).toEqual({ [m]: 2 });

    const local = {
      items: [
        { productSizeId: m, quantity: 1 },
        { productSizeId: g, quantity: 9 },
      ],
    };
    const merge = () =>
      request(server).post("/api/v1/cart/merge").set("Cookie", cookie).send(local).expect(200);
    const merged = await merge();
    expect(merged.body.hadItems).toBe(true);
    expect(quantities(merged.body.items)).toEqual({ [m]: 2, [g]: 5 });
    expect(merged.body.notices).toHaveLength(1);
    // Repetir o envio não soma.
    expect(quantities((await merge()).body.items)).toEqual({ [m]: 2, [g]: 5 });

    await prisma.productSize.update({ where: { id: m }, data: { stockQuantity: 0 } });
    const adjusted = await request(server).get("/api/v1/cart").set("Cookie", cookie).expect(200);
    expect(quantities(adjusted.body.items)).toEqual({ [g]: 5 });
    expect(adjusted.body.notices[0]).toMatch(/não está mais disponível/);

    await request(server)
      .post("/api/v1/orders")
      .set("Cookie", cookie)
      .send({
        clientRequestId: "01970000-0000-4000-8000-000000000001",
        items: [{ productSizeId: g, quantity: 5, unitPriceCents: 6500 }],
      })
      .expect(201);
    expect(await prisma.cartItem.count()).toBe(0);
  });
});
