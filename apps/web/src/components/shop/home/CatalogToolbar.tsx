"use client";

import { SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CatalogClearFiltersButton } from "@/components/shop/home/CatalogClearFiltersButton";
import { CatalogFilterSidebar } from "@/components/shop/home/CatalogFilterSidebar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  buildCatalogHref,
  countActiveCatalogFilters,
  hasActiveCatalogFilters,
} from "@/lib/api/query";
import { cn } from "@/lib/utils";
import type { ListProductsParams, ProductSortBy, SortDir, Tag } from "@/types/product";

interface CatalogToolbarProps {
  tags: Tag[];
  params: ListProductsParams;
  tagsUnavailable?: boolean;
}

const SORT_OPTIONS: Array<{
  value: string;
  label: string;
  sortBy: ProductSortBy;
  sortDir: SortDir;
}> = [
  { value: "name:asc", label: "Nome (A–Z)", sortBy: "name", sortDir: "asc" },
  { value: "name:desc", label: "Nome (Z–A)", sortBy: "name", sortDir: "desc" },
  { value: "priceCents:asc", label: "Menor preço", sortBy: "priceCents", sortDir: "asc" },
  { value: "priceCents:desc", label: "Maior preço", sortBy: "priceCents", sortDir: "desc" },
  { value: "createdAt:desc", label: "Mais recentes", sortBy: "createdAt", sortDir: "desc" },
];

const selectClasses =
  "min-h-11 rounded-xl border border-dea-blue/30 bg-dea-cream px-3 text-sm text-dea-ink outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30";

export function CatalogToolbar({ tags, params, tagsUnavailable = false }: CatalogToolbarProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeCount = countActiveCatalogFilters({ ...params, search: undefined });
  const hasActiveFilters = hasActiveCatalogFilters({ ...params, search: undefined });
  const currentSort = `${params.sortBy ?? "name"}:${params.sortDir ?? "asc"}`;

  function handleSortChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const option = SORT_OPTIONS.find((item) => item.value === event.target.value);
    if (!option) return;
    const href = buildCatalogHref(params, {
      sortBy: option.sortBy,
      sortDir: option.sortDir,
      page: 1,
    });
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-2 lg:justify-end",
        pending && "opacity-75 transition-opacity",
      )}
    >
      <div className="flex flex-wrap items-center gap-2 lg:hidden">
        <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" className="bg-dea-cream">
              <SlidersHorizontal aria-hidden="true" />
              Filtros
              {activeCount > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-flex min-w-5 items-center justify-center rounded-full bg-dea-blue px-1.5 text-xs font-bold text-dea-cream"
                  >
                    {activeCount}
                  </span>
                  <span className="sr-only">({activeCount} ativos)</span>
                </>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="gap-0 p-0">
            <SheetHeader className="border-b border-dea-line pr-14">
              <SheetTitle className="font-display text-xl font-black font-soft text-dea-blue">
                Filtros
              </SheetTitle>
              <SheetDescription>
                Refine a vitrine por categoria, tamanho, preço e disponibilidade.
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-4 py-4">
              <CatalogFilterSidebar tags={tags} params={params} tagsUnavailable={tagsUnavailable} />
            </div>
            <SheetFooter className="border-t border-dea-line">
              <Button type="button" onClick={() => setFiltersOpen(false)} className="w-full">
                Ver resultados
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
        {hasActiveFilters && <CatalogClearFiltersButton params={params} />}
      </div>

      <select
        aria-label="Ordenar por"
        value={currentSort}
        onChange={handleSortChange}
        className={cn(selectClasses, "ml-auto")}
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
