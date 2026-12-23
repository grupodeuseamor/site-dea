import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, ProductSizeType } from "../src/generated/prisma/client.js";

const PLACEHOLDER_IMAGE_URL =
  "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTWanr4INO-jQQ-yic_5NeC1Nz5pOkrSTMS1hTYT9otb_lsAmSY0sKYCk0&s=10";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL não configurada para executar o seed.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function ensureTag(name: string, slug: string) {
  const existing = await prisma.tag.findFirst({
    where: { slug, deletedAt: null },
  });
  if (existing) {
    return prisma.tag.update({
      where: { id: existing.id },
      data: { name, active: true },
    });
  }
  return prisma.tag.create({
    data: { name, slug, active: true },
  });
}

interface SeedProductInput {
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  imageAlt: string;
  tagId: string;
  sizes: Array<{ size: ProductSizeType; stockQuantity: number }>;
}

async function ensureProduct(input: SeedProductInput) {
  const existing = await prisma.product.findFirst({
    where: { slug: input.slug, deletedAt: null },
  });

  const product = existing
    ? await prisma.product.update({
        where: { id: existing.id },
        data: {
          name: input.name,
          description: input.description,
          priceCents: input.priceCents,
          active: true,
        },
      })
    : await prisma.product.create({
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description,
          priceCents: input.priceCents,
          active: true,
        },
      });

  for (const item of input.sizes) {
    await prisma.productSize.upsert({
      where: {
        productId_size: {
          productId: product.id,
          size: item.size,
        },
      },
      create: {
        productId: product.id,
        size: item.size,
        stockQuantity: item.stockQuantity,
        active: true,
      },
      update: {
        stockQuantity: item.stockQuantity,
        active: true,
        deletedAt: null,
      },
    });
  }

  await prisma.productImage.upsert({
    where: {
      productId_position: {
        productId: product.id,
        position: 1,
      },
    },
    create: {
      productId: product.id,
      url: PLACEHOLDER_IMAGE_URL,
      alt: input.imageAlt,
      position: 1,
    },
    update: {
      url: PLACEHOLDER_IMAGE_URL,
      alt: input.imageAlt,
    },
  });

  await prisma.productTag.upsert({
    where: {
      productId_tagId: {
        productId: product.id,
        tagId: input.tagId,
      },
    },
    create: {
      productId: product.id,
      tagId: input.tagId,
    },
    update: {},
  });

  return product;
}

async function main() {
  const [tagCamisetas, tagDevocao, tagAcessorios] = await Promise.all([
    ensureTag("Camisetas", "camisetas"),
    ensureTag("Devoção", "devocao"),
    ensureTag("Acessórios", "acessorios"),
  ]);

  const camiseta = await ensureProduct({
    name: "Camiseta Sagrado Coração",
    slug: "camiseta-sagrado-coracao",
    description:
      'Camiseta 100% algodão azul com o Sagrado Coração estampado na frente e "Deus é Amor" nas costas.',
    priceCents: 6500,
    imageAlt: "Camiseta Sagrado Coração — imagem ilustrativa",
    tagId: tagCamisetas.id,
    sizes: [
      { size: ProductSizeType.P, stockQuantity: 10 },
      { size: ProductSizeType.M, stockQuantity: 15 },
      { size: ProductSizeType.G, stockQuantity: 12 },
      { size: ProductSizeType.GG, stockQuantity: 6 },
    ],
  });

  await ensureProduct({
    name: "Terço de Madeira Azul",
    slug: "terco-madeira-azul",
    description: "Terço artesanal com contas de madeira pintadas de azul e crucifixo de metal.",
    priceCents: 2500,
    imageAlt: "Terço de Madeira Azul — imagem ilustrativa",
    tagId: tagDevocao.id,
    sizes: [{ size: ProductSizeType.UNICO, stockQuantity: 20 }],
  });

  await ensureProduct({
    name: "Caneca Deus é Amor",
    slug: "caneca-deus-e-amor",
    description: "Caneca de cerâmica 325 ml com o logo do grupo. Pode ir ao micro-ondas.",
    priceCents: 3500,
    imageAlt: "Caneca Deus é Amor — imagem ilustrativa",
    tagId: tagAcessorios.id,
    sizes: [{ size: ProductSizeType.UNICO, stockQuantity: 18 }],
  });

  await prisma.storeSettings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      featuredProductId: camiseta.id,
      featuredImageUrl: null,
      featuredImageAlt: null,
    },
    update: {
      featuredProductId: camiseta.id,
      featuredImageUrl: null,
      featuredImageAlt: null,
    },
  });
}

main()
  .catch((error: unknown) => {
    console.error("Erro ao executar seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
