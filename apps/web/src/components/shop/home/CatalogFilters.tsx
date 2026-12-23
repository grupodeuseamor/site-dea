"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { buildCatalogHref, hasActiveCatalogFilters } from "@/lib/api/query";
import { cn } from "@/lib/utils";
import {
  type ListProductsParams,
  PRODUCT_SIZE_TYPES,
  type ProductSizeType,
  type ProductSortBy,
  type SortDir,
  type Tag,
} from "@/types/product";

interface CatalogFiltersProps {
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

export function CatalogFilters({ tags, params, tagsUnavailable = false }: CatalogFiltersProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [searchValue, setSearchValue] = useState(params.search ?? "");
  const searchId = useId();
  const sizeId = useId();
  const sortId = useId();

  useEffect(() => {
    setSearchValue(params.search ?? "");
  }, [params.search]);

  function navigate(patch: Partial<ListProductsParams>) {
    const href = buildCatalogHref(params, { ...patch, page: 1 });
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchValue.trim();
    navigate({ search: trimmed || undefined });
  }

  const currentSort = `${params.sortBy ?? "name"}:${params.sortDir ?? "asc"}`;
  const filtersActive = hasActiveCatalogFilters(params);

  return (
    <search
      aria-label="Filtros do catálogo"
      className={cn("mb-6 flex flex-col gap-4", pending && "opacity-75 transition-opacity")}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <form onSubmit={handleSearchSubmit} className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={searchId} className="text-sm font-semibold text-dea-muted">
            Buscar
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-dea-muted"
              />
              <input
                id={searchId}
                type="search"
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                placeholder="Ex.: camiseta, terço..."
                className="min-h-11 w-full rounded-lg border border-dea-line bg-dea-cream pr-3 pl-9 text-base text-dea-ink outline-none placeholder:text-dea-muted focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
              />
            </div>
            <Button type="submit" variant="secondary">
              Filtrar
            </Button>
          </div>
        </form>

        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor={sizeId} className="text-sm font-semibold text-dea-muted">
              Tamanho
            </label>
            <select
              id={sizeId}
              value={params.size ?? ""}
              onChange={(event) => {
                const value = event.target.value as ProductSizeType | "";
                navigate({ size: value || undefined });
              }}
              className="min-h-11 rounded-lg border border-dea-line bg-dea-cream px-3 text-sm text-dea-ink outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
            >
              <option value="">Todos</option>
              {PRODUCT_SIZE_TYPES.map((size) => (
                <option key={size} value={size}>
                  {size === "UNICO" ? "Único" : size}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor={sortId} className="text-sm font-semibold text-dea-muted">
              Ordenar
            </label>
            <select
              id={sortId}
              value={currentSort}
              onChange={(event) => {
                const option = SORT_OPTIONS.find((item) => item.value === event.target.value);
                if (option) {
                  navigate({ sortBy: option.sortBy, sortDir: option.sortDir });
                }
              }}
              className="min-h-11 rounded-lg border border-dea-line bg-dea-cream px-3 text-sm text-dea-ink outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <Button
            type="button"
            variant={params.inStock ? "default" : "outline"}
            aria-pressed={Boolean(params.inStock)}
            onClick={() => navigate({ inStock: params.inStock ? undefined : true })}
          >
            Só em estoque
          </Button>
        </div>
      </div>

      {tags.length > 0 && (
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">Filtrar por tag</legend>
          <Button
            type="button"
            size="default"
            variant={!params.tag ? "default" : "outline"}
            aria-pressed={!params.tag}
            onClick={() => navigate({ tag: undefined })}
            className="rounded-full"
          >
            Todos
          </Button>
          {tags.map((tag) => {
            const active = params.tag === tag.slug;
            return (
              <Button
                key={tag.id}
                type="button"
                size="default"
                variant={active ? "default" : "outline"}
                aria-pressed={active}
                onClick={() => navigate({ tag: active ? undefined : tag.slug })}
                className="rounded-full"
              >
                {tag.name}
              </Button>
            );
          })}
        </fieldset>
      )}

      {tagsUnavailable && (
        <p className="text-sm text-dea-muted">Filtros por tag temporariamente indisponíveis.</p>
      )}

      {filtersActive && (
        <div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setSearchValue("");
              navigate({
                search: undefined,
                tag: undefined,
                size: undefined,
                inStock: undefined,
              });
            }}
            className="text-dea-blue"
          >
            <X aria-hidden="true" />
            Limpar filtros
          </Button>
        </div>
      )}
    </search>
  );
}
