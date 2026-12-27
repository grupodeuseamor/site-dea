"use client";

import { SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CatalogClearFiltersButton } from "@/components/shop/home/CatalogClearFiltersButton";
import { CatalogFilterSidebar } from "@/components/shop/home/CatalogFilterSidebar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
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
  resultCount: number;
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

export function CatalogToolbar({
  tags,
  params,
  tagsUnavailable = false,
  resultCount,
}: CatalogToolbarProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeCount = countActiveCatalogFilters({ ...params, search: undefined });
  const hasActiveFilters = hasActiveCatalogFilters({ ...params, search: undefined });
  const currentSort = `${params.sortBy ?? "name"}:${params.sortDir ?? "asc"}`;

  function handleSortChange(value: string) {
    const option = SORT_OPTIONS.find((item) => item.value === value);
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
          <SheetContent side="left" className="gap-0 p-0" aria-describedby={undefined}>
            <SheetHeader className="border-b border-dea-line pr-14">
              <SheetTitle className="font-display text-xl font-black font-soft text-dea-blue">
                Filtros
              </SheetTitle>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-4 py-4">
              <CatalogFilterSidebar tags={tags} params={params} tagsUnavailable={tagsUnavailable} />
            </div>
            <SheetFooter className="border-t border-dea-line">
              <Button type="button" onClick={() => setFiltersOpen(false)} className="w-full">
                {resultCount === 0
                  ? "Ver resultados"
                  : `Ver ${resultCount} ${resultCount === 1 ? "produto" : "produtos"}`}
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
        {hasActiveFilters && <CatalogClearFiltersButton params={params} />}
      </div>

      <Select value={currentSort} onValueChange={handleSortChange}>
        <SelectTrigger aria-label="Ordenar por" className="ml-auto">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          {SORT_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
