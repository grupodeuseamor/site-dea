import "reflect-metadata";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { issueAccessToken } from "../src/auth/auth.tokens.js";
import { UserRole } from "../src/generated/prisma/client.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { resetTestDatabase } from "./helpers/test-db.js";

const runDbE2e = process.env.RUN_DB_E2E === "true";
const SECRET = "test-auth-secret-com-pelo-menos-32-caracteres";

describe.skipIf(!runDbE2e)("Catálogo (e2e com PostgreSQL real)", () => {
  let app: INestApplication;
  let adminCookie: string;
  let tagId: string;
  let productId: string;
  let image1Id: string;
  let image2Id: string;

  const uniqueSuffix = Date.now().toString(36);
  const tagSlug = `tag-e2e-${uniqueSuffix}`;
  const productSlug = `produto-e2e-${uniqueSuffix}`;
  const imageUrl =
    "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTWanr4INO-jQQ-yic_5NeC1Nz5pOkrSTMS1hTYT9otb_lsAmSY0sKYCk0&s=10";

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.ENABLE_DOCS = "false";
    process.env.ENABLE_METRICS_ENDPOINT = "false";
    process.env.CORS_ORIGINS = "http://localhost:3000";

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(helmet({ contentSecurityPolicy: false }));
    app.use(cookieParser());
    app.setGlobalPrefix("api", { exclude: ["health/{*path}", "metrics"] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await resetTestDatabase(app.get(PrismaService));
      await app.close();
    }
  });

  beforeEach(async () => {
    await resetTestDatabase(app.get(PrismaService));
    const prisma = app.get(PrismaService);
    const admin = await prisma.user.create({
      data: { name: "Admin Catálogo E2E", role: UserRole.ADMIN },
    });
    const token = await issueAccessToken({
      userId: admin.id,
      sessionId: "01940000-0000-7000-8000-0000000000cc",
      secret: SECRET,
      ttlSeconds: 3600,
    });
    adminCookie = `dea_access=${token}`;
  });

  it("executa fluxo completo de tag -> produto -> salvamento completo -> store-settings -> soft delete", async () => {
    // Cria tag
    const tagRes = await request(app.getHttpServer())
      .post("/api/v1/admin/tags")
      .set("Cookie", adminCookie)
      .send({ name: `Tag E2E ${uniqueSuffix}`, slug: tagSlug })
      .expect(201);
    tagId = tagRes.body.id;

    const secondTagSlug = `${tagSlug}-b`;
    const secondTagRes = await request(app.getHttpServer())
      .post("/api/v1/admin/tags")
      .set("Cookie", adminCookie)
      .send({ name: `Tag E2E B ${uniqueSuffix}`, slug: secondTagSlug })
      .expect(201);
    const secondTagId: string = secondTagRes.body.id;

    // Cria produto com 2 tamanhos e 2 imagens
    const prodRes = await request(app.getHttpServer())
      .post("/api/v1/admin/products")
      .set("Cookie", adminCookie)
      .send({
        name: `Produto E2E ${uniqueSuffix}`,
        slug: productSlug,
        description: "Descrição de teste e2e",
        priceCents: 4500,
        internalNote: "Nota secreta e2e",
        sizes: [
          { size: "G", stockQuantity: 3, active: true },
          { size: "P", stockQuantity: 5, active: true },
        ],
        images: [
          { url: imageUrl, alt: "Imagem 1" },
          { url: imageUrl, alt: "Imagem 2" },
        ],
        tagIds: [tagId, secondTagId],
      })
      .expect(201);

    productId = prodRes.body.id;
    image1Id = prodRes.body.images[0].id;
    image2Id = prodRes.body.images[1].id;

    // Endpoint público lista ordenado, filtra por tag/tamanho/estoque e omite internalNote
    const listRes = await request(app.getHttpServer())
      .get("/api/v1/products")
      .query({ tag: tagSlug, size: "P", inStock: "true" })
      .expect(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].internalNote).toBeUndefined();
    expect(listRes.body.items[0].sizes.map((s: { size: string }) => s.size)).toEqual(["P", "G"]);

    // Várias tags exigem todas (AND); tamanhos combinam por OR; mais faixa de preço
    const multiRes = await request(app.getHttpServer())
      .get("/api/v1/products")
      .query({
        tags: `${tagSlug},${secondTagSlug}`,
        sizes: "M,P",
        minPriceCents: "4000",
        maxPriceCents: "5000",
        inStock: "true",
      })
      .expect(200);
    expect(multiRes.body.items).toHaveLength(1);

    const missingTagRes = await request(app.getHttpServer())
      .get("/api/v1/products")
      .query({ tags: `${tagSlug},outra-tag-inexistente` })
      .expect(200);
    expect(missingTagRes.body.items).toHaveLength(0);

    const emptySizeRes = await request(app.getHttpServer())
      .get("/api/v1/products")
      .query({ tags: tagSlug, sizes: "M" })
      .expect(200);
    expect(emptySizeRes.body.items).toHaveLength(0);

    const emptyPriceRes = await request(app.getHttpServer())
      .get("/api/v1/products")
      .query({ tag: tagSlug, maxPriceCents: "4000" })
      .expect(200);
    expect(emptyPriceRes.body.items).toHaveLength(0);

    await request(app.getHttpServer())
      .get("/api/v1/products")
      .query({ minPriceCents: "5000", maxPriceCents: "4000" })
      .expect(400);

    // Listagem administrativa aceita os mesmos filtros e expõe internalNote
    const adminListRes = await request(app.getHttpServer())
      .get("/api/v1/admin/products")
      .set("Cookie", adminCookie)
      .query({ tags: tagSlug, sizes: "P", minPriceCents: "4000", maxPriceCents: "5000" })
      .expect(200);
    expect(adminListRes.body.items).toHaveLength(1);
    expect(adminListRes.body.items[0].internalNote).toBe("Nota secreta e2e");

    // Salva o produto completo reordenando as imagens (UNIQUE de posição em 2 fases)
    const fullProduct = {
      name: `Produto E2E ${uniqueSuffix}`,
      slug: productSlug,
      description: "Descrição de teste e2e",
      priceCents: 4500,
      active: true,
      internalNote: "Nota secreta e2e",
      tagIds: [tagId],
    };
    const reorderRes = await request(app.getHttpServer())
      .put(`/api/v1/admin/products/${productId}`)
      .set("Cookie", adminCookie)
      .send({
        ...fullProduct,
        sizes: [
          { size: "G", stockQuantity: 3, active: true },
          { size: "P", stockQuantity: 5, active: true },
        ],
        images: [
          { kind: "existing", id: image2Id, alt: "Imagem 2" },
          { kind: "existing", id: image1Id, alt: "Imagem 1" },
        ],
      })
      .expect(200);
    expect(reorderRes.body.images[0]).toMatchObject({ id: image2Id, position: 1 });

    // Atualiza store-settings com fallback para position=1
    await request(app.getHttpServer())
      .put("/api/v1/admin/store-settings")
      .set("Cookie", adminCookie)
      .send({ featuredProductId: productId, featuredImageUrl: null, featuredImageAlt: null })
      .expect(200);

    const heroRes = await request(app.getHttpServer()).get("/api/v1/store-settings").expect(200);
    expect(heroRes.body.featuredProduct.id).toBe(productId);
    expect(heroRes.body.featuredImage.alt).toBe("Imagem 2");

    // Remove uma imagem (recompacta) e um tamanho (soft delete) pelo salvamento completo
    const trimmedRes = await request(app.getHttpServer())
      .put(`/api/v1/admin/products/${productId}`)
      .set("Cookie", adminCookie)
      .send({
        ...fullProduct,
        sizes: [{ size: "P", stockQuantity: 5, active: true }],
        images: [{ kind: "existing", id: image1Id, alt: "Imagem 1" }],
      })
      .expect(200);
    expect(trimmedRes.body.images).toEqual([
      expect.objectContaining({ id: image1Id, position: 1 }),
    ]);
    expect(
      trimmedRes.body.sizes.find((item: { size: string }) => item.size === "G").deletedAt,
    ).not.toBeNull();

    // Soft delete de produto e tag
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/products/${productId}`)
      .set("Cookie", adminCookie)
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/tags/${tagId}`)
      .set("Cookie", adminCookie)
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/tags/${secondTagId}`)
      .set("Cookie", adminCookie)
      .expect(200);

    await request(app.getHttpServer()).get(`/api/v1/products/${productSlug}`).expect(404);
  });
});
