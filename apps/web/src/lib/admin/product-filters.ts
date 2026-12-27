import { firstValue, type RawSearchParams } from "@/lib/api/query";

export interface ProductFilters {
  search?: string;
  active?: boolean;
  includeDeleted: boolean;
}

export function parseProductStatus(value: string | undefined): boolean | undefined {
  return value === "true" ? true : value === "false" ? false : undefined;
}

export function parseProductFilters(raw: RawSearchParams): ProductFilters {
  return {
    search: firstValue(raw.search)?.trim().slice(0, 120) || undefined,
    active: parseProductStatus(firstValue(raw.active)),
    includeDeleted: firstValue(raw.includeDeleted) === "true",
  };
}

export function buildProductsHref(filters: ProductFilters, page = 1): string {
  const query = new URLSearchParams();
  if (filters.search) query.set("search", filters.search);
  if (filters.active !== undefined) query.set("active", String(filters.active));
  if (filters.includeDeleted) query.set("includeDeleted", "true");
  if (page > 1) query.set("page", String(page));
  const encoded = query.toString();
  return encoded ? `/admin?${encoded}` : "/admin";
}
