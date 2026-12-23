import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { buildCatalogHref } from "@/lib/api/query";
import type { ListProductsParams, PaginationMeta } from "@/types/product";

interface CatalogPaginationProps {
  meta: PaginationMeta;
  params: ListProductsParams;
}

export function CatalogPagination({ meta, params }: CatalogPaginationProps) {
  if (meta.totalPages <= 1) return null;

  const hasPrev = meta.page > 1;
  const hasNext = meta.page < meta.totalPages;

  return (
    <nav aria-label="Paginação do catálogo" className="mt-8 flex items-center justify-center gap-3">
      {hasPrev ? (
        <Button asChild variant="outline">
          <Link href={buildCatalogHref(params, { page: meta.page - 1 })}>
            <ChevronLeft aria-hidden="true" /> Anterior
          </Link>
        </Button>
      ) : (
        <Button variant="outline" disabled>
          <ChevronLeft aria-hidden="true" /> Anterior
        </Button>
      )}

      <span className="text-sm font-medium text-dea-muted tabular-nums">
        Página {meta.page} de {meta.totalPages}
      </span>

      {hasNext ? (
        <Button asChild variant="outline">
          <Link href={buildCatalogHref(params, { page: meta.page + 1 })}>
            Próxima <ChevronRight aria-hidden="true" />
          </Link>
        </Button>
      ) : (
        <Button variant="outline" disabled>
          Próxima <ChevronRight aria-hidden="true" />
        </Button>
      )}
    </nav>
  );
}
