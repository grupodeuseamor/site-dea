"use client";

import { FunnelX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { buildCatalogHref } from "@/lib/api/query";
import { cn } from "@/lib/utils";
import type { ListProductsParams } from "@/types/product";

interface CatalogClearFiltersButtonProps {
  params: ListProductsParams;
  className?: string;
}

export function CatalogClearFiltersButton({ params, className }: CatalogClearFiltersButtonProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function clearFilters() {
    const href = buildCatalogHref(params, {
      tags: undefined,
      sizes: undefined,
      minPriceCents: undefined,
      maxPriceCents: undefined,
      inStock: undefined,
      page: 1,
    });
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Limpar filtros"
      title="Limpar filtros"
      onClick={clearFilters}
      disabled={pending}
      className={cn("shrink-0 text-dea-blue", className)}
    >
      <FunnelX aria-hidden="true" />
    </Button>
  );
}
