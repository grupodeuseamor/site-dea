"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { buildCatalogHref, normalizeCatalogSearchInput } from "@/lib/api/query";
import { cn } from "@/lib/utils";
import type { ListProductsParams } from "@/types/product";

interface CatalogSearchProps {
  params: ListProductsParams;
}

const controlClasses =
  "min-h-11 w-full rounded-xl border border-dea-blue/30 bg-dea-cream px-3 text-base text-dea-ink outline-none placeholder:text-dea-muted focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30";

export function CatalogSearch({ params }: CatalogSearchProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [searchValue, setSearchValue] = useState(params.search ?? "");
  const lastAppliedRef = useRef<string | undefined>(params.search);

  useEffect(() => {
    lastAppliedRef.current = params.search;
    setSearchValue((current) => {
      if (params.search) {
        return current.trim() === params.search ? current : params.search;
      }
      return normalizeCatalogSearchInput(current) === undefined ? current : "";
    });
  }, [params.search]);

  function applySearch() {
    const nextSearch = normalizeCatalogSearchInput(searchValue);
    if (nextSearch === lastAppliedRef.current) return;
    lastAppliedRef.current = nextSearch;
    const href = buildCatalogHref(params, { search: nextSearch, page: 1 });
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applySearch();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      applySearch();
    }
  }

  return (
    <search aria-label="Buscar no catálogo" className="w-full min-w-0 lg:flex-1">
      <form
        onSubmit={handleSubmit}
        aria-busy={pending || undefined}
        className={cn("flex flex-col", pending && "opacity-75 transition-opacity")}
      >
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-dea-muted"
          />
          <input
            type="search"
            aria-label="Buscar"
            value={searchValue}
            maxLength={120}
            onChange={(event) => setSearchValue(event.target.value)}
            onBlur={applySearch}
            onKeyDown={handleKeyDown}
            placeholder="Camiseta, terço..."
            className={cn(controlClasses, "pr-3 pl-9")}
          />
        </div>
      </form>
    </search>
  );
}
