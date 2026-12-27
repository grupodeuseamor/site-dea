import { sortSizes } from "../products/products.mapper.js";
import type { DemandRow, WishlistRow } from "./wishlist.repository.js";
import type { WishlistDemandResponse, WishlistItemResponse } from "./wishlist.schema.js";

type DemandProduct = WishlistDemandResponse["products"][number];

function coverOf(product: WishlistRow["productSize"]["product"]) {
  return {
    image: product.images[0]?.url ?? "",
    imageAlt: product.images[0]?.alt ?? product.name,
  };
}

export function toWishlistItemResponse(row: WishlistRow): WishlistItemResponse {
  const { productSize, quantity, createdAt } = row;
  const { product } = productSize;
  return {
    productSizeId: productSize.id,
    slug: product.slug,
    name: product.name,
    size: productSize.size,
    priceCents: product.priceCents,
    ...coverOf(product),
    quantity,
    available: productSize.stockQuantity > 0,
    createdAt: createdAt.toISOString(),
  };
}

/** Agrupa por produto e tamanho; os produtos mais pedidos vêm primeiro. */
export function toDemandResponse(rows: DemandRow[]): WishlistDemandResponse {
  const products = new Map<string, DemandProduct>();

  for (const { productSize, user, quantity, createdAt } of rows) {
    const { product } = productSize;
    let entry = products.get(product.id);
    if (!entry) {
      entry = {
        productId: product.id,
        name: product.name,
        ...coverOf(product),
        active: product.active,
        totalQuantity: 0,
        totalPeople: 0,
        sizes: [],
      };
      products.set(product.id, entry);
    }
    let size = entry.sizes.find((item) => item.productSizeId === productSize.id);
    if (!size) {
      size = { productSizeId: productSize.id, size: productSize.size, quantity: 0, people: [] };
      entry.sizes.push(size);
    }
    size.quantity += quantity;
    size.people.push({
      userId: user.id,
      name: user.name,
      phone: user.phone,
      emails: [...new Set(user.oauthAccounts.map((account) => account.email))],
      quantity,
      createdAt: createdAt.toISOString(),
    });
    entry.totalQuantity += quantity;
  }

  const list = [...products.values()].map((entry) => ({
    ...entry,
    totalPeople: new Set(entry.sizes.flatMap((size) => size.people.map((person) => person.userId)))
      .size,
    sizes: sortSizes(entry.sizes),
  }));
  list.sort((a, b) => b.totalQuantity - a.totalQuantity || a.name.localeCompare(b.name, "pt-BR"));

  return { products: list };
}
