"use client";

import { useEffect, useState } from "react";
import {
  ClearFilters,
  SearchFilter,
  useFilterNavigation,
} from "@/components/admin/filter-controls";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  buildProductsHref,
  type ProductFilters,
  parseProductStatus,
} from "@/lib/admin/product-filters";
import { normalizeCatalogSearchInput } from "@/lib/api/query";
import { cn } from "@/lib/utils";

export function ProductFiltersBar({ filters }: { filters: ProductFilters }) {
  const { pending, navigate } = useFilterNavigation(buildProductsHref(filters));
  const [search, setSearch] = useState(filters.search ?? "");
  // Lista e caixa respondem na hora; a URL só muda quando a página nova chega.
  const [status, setStatus] = useState(filters.active);
  const [includeDeleted, setIncludeDeleted] = useState(filters.includeDeleted);
  const active = Boolean(filters.search || filters.active !== undefined || filters.includeDeleted);

  // Acompanha a URL (voltar do navegador, por exemplo).
  useEffect(() => {
    setSearch((current) => filters.search ?? (normalizeCatalogSearchInput(current) ? "" : current));
  }, [filters.search]);

  useEffect(() => {
    setStatus(filters.active);
    setIncludeDeleted(filters.includeDeleted);
  }, [filters.active, filters.includeDeleted]);

  /** Usa o texto do campo, para uma escolha não descartar o que foi digitado. */
  function apply(patch: Partial<ProductFilters> = {}) {
    navigate(
      buildProductsHref({
        search: normalizeCatalogSearchInput(search),
        active: status,
        includeDeleted,
        ...patch,
      }),
    );
  }

  function clearFilters() {
    setSearch("");
    setStatus(undefined);
    setIncludeDeleted(false);
    navigate(buildProductsHref({ includeDeleted: false }));
  }

  return (
    <search
      aria-label="Filtrar produtos"
      aria-busy={pending || undefined}
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center",
        pending && "opacity-75 transition-opacity",
      )}
    >
      <SearchFilter
        label="Buscar"
        value={search}
        placeholder="Nome ou descrição..."
        onChange={setSearch}
        onApply={() => apply()}
      />

      <Select
        value={status === undefined ? "all" : String(status)}
        onValueChange={(value) => {
          const next = parseProductStatus(value);
          setStatus(next);
          apply({ active: next });
        }}
      >
        <SelectTrigger aria-label="Status" className="sm:w-32">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value="all">Todos</SelectItem>
          <SelectItem value="true">Ativos</SelectItem>
          <SelectItem value="false">Inativos</SelectItem>
        </SelectContent>
      </Select>

      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-dea-ink">
          <input
            type="checkbox"
            checked={includeDeleted}
            onChange={(event) => {
              setIncludeDeleted(event.target.checked);
              apply({ includeDeleted: event.target.checked });
            }}
            className="size-4 accent-dea-blue"
          />
          Incluir removidos
        </label>
        {active && <ClearFilters onClear={clearFilters} />}
      </div>
    </search>
  );
}
