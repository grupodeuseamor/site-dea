"use client";

import { useEffect, useState } from "react";
import {
  ClearFilters,
  SearchFilter,
  TextFilter,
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
  buildOrdersHref,
  type OrderFilters,
  parseOrderNumber,
  parseOrderStatus,
} from "@/lib/admin/order-filters";
import { normalizeCatalogSearchInput } from "@/lib/api/query";
import { ORDER_STATUS_LABELS } from "@/lib/orders";
import { cn } from "@/lib/utils";

/** Mesmo comportamento da vitrine: texto aplica no Enter ou ao sair do campo; lista, na escolha. */
export function OrderFiltersBar({ filters }: { filters: OrderFilters }) {
  const { pending, navigate } = useFilterNavigation(buildOrdersHref(filters));
  const [search, setSearch] = useState(filters.search ?? "");
  const [number, setNumber] = useState(filters.number?.toString() ?? "");
  const [status, setStatus] = useState(filters.status);
  const active = Boolean(filters.search || filters.number || filters.status);

  // Acompanha a URL (voltar do navegador, por exemplo).
  useEffect(() => {
    setSearch((current) => filters.search ?? (normalizeCatalogSearchInput(current) ? "" : current));
    setNumber(
      (current) => filters.number?.toString() ?? (parseOrderNumber(current) ? "" : current),
    );
  }, [filters.search, filters.number]);

  useEffect(() => {
    setStatus(filters.status);
  }, [filters.status]);

  /** Monta a URL com o que está nos campos, para uma escolha não descartar o texto digitado. */
  function apply() {
    navigate(
      buildOrdersHref({
        search: normalizeCatalogSearchInput(search),
        number: parseOrderNumber(number),
        status,
      }),
    );
  }

  function clearFilters() {
    setSearch("");
    setNumber("");
    setStatus(undefined);
    navigate(buildOrdersHref({}));
  }

  return (
    <search
      aria-label="Filtrar pedidos"
      aria-busy={pending || undefined}
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center",
        pending && "opacity-75 transition-opacity",
      )}
    >
      <SearchFilter
        label="Cliente"
        value={search}
        placeholder="Nome ou telefone..."
        onChange={setSearch}
        onApply={() => apply()}
      />

      <TextFilter
        label="Número do pedido"
        inputMode="numeric"
        value={number}
        placeholder="Nº do pedido"
        onChange={setNumber}
        onApply={() => apply()}
        className="sm:w-36"
      />

      <div className="flex items-center gap-2">
        <Select
          value={status ?? "all"}
          onValueChange={(value) => {
            const next = parseOrderStatus(value);
            setStatus(next);
            // "Todas" vira `undefined`, que no `apply` significaria manter a etapa atual.
            navigate(
              buildOrdersHref({
                search: normalizeCatalogSearchInput(search),
                number: parseOrderNumber(number),
                status: next,
              }),
            );
          }}
        >
          <SelectTrigger aria-label="Etapa" className="flex-1 sm:w-56 sm:flex-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="all">Todas as etapas</SelectItem>
            {Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {active && <ClearFilters onClear={clearFilters} />}
      </div>
    </search>
  );
}
