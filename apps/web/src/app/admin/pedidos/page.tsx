import Link from "next/link";
import { Suspense } from "react";
import { OrderFiltersBar } from "@/components/admin/OrderFiltersBar";
import { OrdersManager } from "@/components/admin/OrdersManager";
import { ApiErrorState } from "@/components/shop/shared/ApiErrorState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { buildOrdersHref, parseOrderFilters } from "@/lib/admin/order-filters";
import { listAdminOrders } from "@/lib/api/admin";
import { firstValue } from "@/lib/api/query";

interface AdminOrdersPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function OrdersSection({ searchParams }: AdminOrdersPageProps) {
  const raw = await searchParams;
  const filters = parseOrderFilters(raw);
  const page = Math.max(1, Number.parseInt(firstValue(raw.page) ?? "1", 10) || 1);
  const result = await listAdminOrders({ page, ...filters });

  if (!result.ok) {
    return <ApiErrorState title="Não foi possível carregar os pedidos" />;
  }
  const { items, meta } = result.data;

  return (
    <div className="flex flex-col gap-4">
      <OrderFiltersBar filters={filters} />

      <OrdersManager orders={items} />

      {meta.totalPages > 1 && (
        <nav aria-label="Paginação de pedidos" className="flex items-center justify-center gap-3">
          {meta.page > 1 && (
            <Button asChild variant="outline">
              <Link href={buildOrdersHref(filters, meta.page - 1)}>Anterior</Link>
            </Button>
          )}
          <span className="text-sm text-dea-muted tabular-nums">
            Página {meta.page} de {meta.totalPages}
          </span>
          {meta.page < meta.totalPages && (
            <Button asChild variant="outline">
              <Link href={buildOrdersHref(filters, meta.page + 1)}>Próxima</Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}

export const instant = false;

export default function AdminOrdersPage({ searchParams }: AdminOrdersPageProps) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Pedidos</h1>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <OrdersSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
