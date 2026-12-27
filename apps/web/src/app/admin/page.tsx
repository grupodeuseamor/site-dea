import { Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { InternalNoteButton } from "@/components/admin/InternalNoteButton";
import { ProductFiltersBar } from "@/components/admin/ProductFiltersBar";
import { ApiErrorState } from "@/components/shop/shared/ApiErrorState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { buildProductsHref, parseProductFilters } from "@/lib/admin/product-filters";
import { listAdminProducts } from "@/lib/api/admin";
import { firstValue } from "@/lib/api/query";
import { formatCentsToBRL } from "@/lib/formatters";

interface AdminProductsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function ListSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">Carregando produtos…</span>
      {[0, 1, 2].map((index) => (
        <Skeleton key={index} className="h-24 w-full rounded-xl" />
      ))}
    </div>
  );
}

async function AdminProductsList({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const filters = parseProductFilters(raw);
  const page = Math.max(1, Number.parseInt(firstValue(raw.page) ?? "1", 10) || 1);

  const result = await listAdminProducts({
    page,
    pageSize: 20,
    ...filters,
    sortBy: "name",
    sortDir: "asc",
  });

  if (!result.ok) {
    return <ApiErrorState title="Não foi possível carregar os produtos administrativos" />;
  }

  const { items, meta } = result.data;

  return (
    <div className="flex flex-col gap-5">
      <ProductFiltersBar filters={filters} />

      {items.length === 0 ? (
        <p className="rounded-xl border border-dea-sand bg-dea-cream p-6 text-center text-dea-muted">
          Nenhum produto encontrado.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((product) => {
            const cover = product.images[0];
            const totalStock = product.sizes
              .filter((size) => size.deletedAt === null && size.active)
              .reduce((sum, size) => sum + size.stockQuantity, 0);
            const isDeleted = product.deletedAt !== null;

            return (
              <li
                key={product.id}
                className="flex flex-col gap-3 rounded-xl border border-dea-sand bg-dea-cream p-3 sm:flex-row sm:items-center sm:p-4"
              >
                <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-dea-sand">
                  {cover && (
                    <Image
                      src={cover.url}
                      alt={cover.alt}
                      fill
                      unoptimized
                      sizes="64px"
                      className="object-cover"
                    />
                  )}
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-semibold text-dea-ink">{product.name}</h2>
                    {isDeleted ? (
                      <span className="rounded-sm bg-dea-heart/10 px-2 py-0.5 text-xs font-semibold text-dea-heart">
                        Removido
                      </span>
                    ) : product.active ? (
                      <span className="rounded-sm bg-dea-good/10 px-2 py-0.5 text-xs font-semibold text-dea-good">
                        Ativo
                      </span>
                    ) : (
                      <span className="rounded-sm bg-dea-muted/15 px-2 py-0.5 text-xs font-semibold text-dea-muted">
                        Inativo
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-dea-muted">
                    {formatCentsToBRL(product.priceCents)} · {totalStock} un. em estoque ·{" "}
                    {product.images.length} foto(s)
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2">
                  {product.internalNote && (
                    <InternalNoteButton productName={product.name} note={product.internalNote} />
                  )}
                  <Button asChild variant="outline" className="flex-1 sm:flex-none">
                    <Link href={`/admin/produtos/${product.id}`}>
                      {isDeleted ? "Visualizar" : "Editar"}
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {meta.totalPages > 1 && (
        <nav
          aria-label="Paginação administrativa"
          className="flex items-center justify-center gap-3"
        >
          {meta.page > 1 ? (
            <Button asChild variant="outline">
              <Link href={buildProductsHref(filters, meta.page - 1)}>Anterior</Link>
            </Button>
          ) : (
            <Button variant="outline" disabled>
              Anterior
            </Button>
          )}
          <span className="text-sm text-dea-muted tabular-nums">
            Página {meta.page} de {meta.totalPages}
          </span>
          {meta.page < meta.totalPages ? (
            <Button asChild variant="outline">
              <Link href={buildProductsHref(filters, meta.page + 1)}>Próxima</Link>
            </Button>
          ) : (
            <Button variant="outline" disabled>
              Próxima
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}

export const instant = false;

export default function AdminProductsPage({ searchParams }: AdminProductsPageProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Produtos</h1>
        <Button asChild size="lg">
          <Link href="/admin/produtos/novo">
            <Plus aria-hidden="true" />
            Novo produto
          </Link>
        </Button>
      </div>

      <Suspense fallback={<ListSkeleton />}>
        <AdminProductsList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
