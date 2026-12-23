import "reflect-metadata";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import helmet from "helmet";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { resetTestDatabase } from "./helpers/test-db.js";

const runDbE2e = process.env.RUN_DB_E2E === "true";

describe.skipIf(!runDbE2e)("Catálogo (e2e com PostgreSQL real)", () => {
  let app: INestApplication;
  let tagId: string;
  let productId: string;
  let sizeId: string;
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
  });

  it("executa fluxo completo de tag -> produto -> tamanhos -> imagens -> reorder -> store-settings -> soft delete", async () => {
    // Cria tag
    const tagRes = await request(app.getHttpServer())
      .post("/api/v1/admin/tags")
      .send({ name: `Tag E2E ${uniqueSuffix}`, slug: tagSlug })
      .expect(201);
    tagId = tagRes.body.id;

    // Cria produto com 2 tamanhos e 2 imagens
    const prodRes = await request(app.getHttpServer())
      .post("/api/v1/admin/products")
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
        tagIds: [tagId],
      })
      .expect(201);

    productId = prodRes.body.id;
    sizeId = prodRes.body.sizes[0].id;
    image1Id = prodRes.body.images[0].id;
    image2Id = prodRes.body.images[1].id;

    // Endpoint público lista ordenado, filtra por tag e omite internalNote
    const listRes = await request(app.getHttpServer())
      .get("/api/v1/products")
      .query({ tag: tagSlug, inStock: "true" })
      .expect(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].internalNote).toBeUndefined();
    expect(listRes.body.items[0].sizes.map((s: { size: string }) => s.size)).toEqual(["P", "G"]);

    // Reordena imagens em 2 fases
    const reorderRes = await request(app.getHttpServer())
      .put(`/api/v1/admin/products/${productId}/images/reorder`)
      .send({ imageIds: [image2Id, image1Id] })
      .expect(200);
    expect(reorderRes.body[0].id).toBe(image2Id);
    expect(reorderRes.body[0].position).toBe(1);

    // Atualiza store-settings com fallback para position=1
    await request(app.getHttpServer())
      .put("/api/v1/admin/store-settings")
      .send({ featuredProductId: productId, featuredImageUrl: null, featuredImageAlt: null })
      .expect(200);

    const heroRes = await request(app.getHttpServer()).get("/api/v1/store-settings").expect(200);
    expect(heroRes.body.featuredProduct.id).toBe(productId);
    expect(heroRes.body.featuredImage.alt).toBe("Imagem 2");

    // Exclui imagem fisicamente e recompacta
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/products/${productId}/images/${image2Id}`)
      .expect(200);

    // Soft delete de tamanho
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/products/${productId}/sizes/${sizeId}`)
      .expect(200);

    // Soft delete de produto e tag
    await request(app.getHttpServer()).delete(`/api/v1/admin/products/${productId}`).expect(200);
    await request(app.getHttpServer()).delete(`/api/v1/admin/tags/${tagId}`).expect(200);

    await request(app.getHttpServer()).get(`/api/v1/products/${productSlug}`).expect(404);
  });
});
