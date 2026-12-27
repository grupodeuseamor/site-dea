import { firstValue, type RawSearchParams } from "@/lib/api/query";
import { ORDER_STATUS_LABELS } from "@/lib/orders";
import type { OrderStatus } from "@/types/order";

export interface OrderFilters {
  search?: string;
  number?: number;
  status?: OrderStatus;
}

/** Aceita "12" e "#12"; outros textos são ignorados. */
export function parseOrderNumber(value: string): number | undefined {
  const digits = value.trim().replace(/^#/, "");
  return /^[1-9]\d{0,8}$/.test(digits) ? Number(digits) : undefined;
}

export function parseOrderStatus(value: string | undefined): OrderStatus | undefined {
  return (Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).find((status) => status === value);
}

/** Lê os filtros da URL, descartando o que a API recusaria. */
export function parseOrderFilters(raw: RawSearchParams): OrderFilters {
  return {
    search: firstValue(raw.search)?.trim().slice(0, 120) || undefined,
    number: parseOrderNumber(firstValue(raw.number) ?? ""),
    status: parseOrderStatus(firstValue(raw.status)),
  };
}

export function buildOrdersHref(filters: OrderFilters, page = 1): string {
  const query = new URLSearchParams();
  if (filters.search) query.set("search", filters.search);
  if (filters.number) query.set("number", String(filters.number));
  if (filters.status) query.set("status", filters.status);
  if (page > 1) query.set("page", String(page));
  const encoded = query.toString();
  return encoded ? `/admin/pedidos?${encoded}` : "/admin/pedidos";
}
