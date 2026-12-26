"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";
import { buildCatalogHref, MAX_PRICE_CENTS } from "@/lib/api/query";
import { formatSizeLabel } from "@/lib/formatters";
import { centsToBRLInput, parseBRLToCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  type ListProductsParams,
  PRODUCT_SIZE_TYPES,
  type ProductSizeType,
  type Tag,
} from "@/types/product";

interface CatalogFilterSidebarProps {
  tags: Tag[];
  params: ListProductsParams;
  tagsUnavailable?: boolean;
}

const controlClasses =
  "min-h-11 w-full rounded-xl border border-dea-line bg-dea-paper px-3 text-base text-dea-ink outline-none placeholder:text-dea-muted focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30";

// Chip de filtro: o checkbox continua real (teclado e leitor de tela), invisível sobre a etiqueta.
const chipInputClasses =
  "peer absolute inset-0 z-10 cursor-pointer appearance-none rounded-full outline-none";

const chipClasses =
  "flex min-h-11 w-full items-center justify-center rounded-full border border-transparent bg-dea-sand px-4 text-center text-sm font-semibold text-dea-blue transition-colors peer-checked:bg-dea-blue peer-checked:text-dea-cream peer-hover:border-dea-blue peer-focus-visible:ring-3 peer-focus-visible:ring-dea-blue/50";

const checkboxLabelClasses =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-base text-dea-ink";

function priceInputMatchesCents(value: string, cents: number | undefined): boolean {
  const trimmed = value.trim();
  if (cents === undefined) return trimmed === "";
  const parsed = parseBRLToCents(trimmed);
  return parsed !== null && parsed === cents;
}

export function CatalogFilterSidebar({
  tags,
  params,
  tagsUnavailable = false,
}: CatalogFilterSidebarProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimisticParams, addOptimisticParams] = useOptimistic(
    params,
    (current: ListProductsParams, patch: Partial<ListProductsParams>) => ({
      ...current,
      ...patch,
    }),
  );
  const [minPriceValue, setMinPriceValue] = useState(
    params.minPriceCents !== undefined ? centsToBRLInput(params.minPriceCents) : "",
  );
  const [maxPriceValue, setMaxPriceValue] = useState(
    params.maxPriceCents !== undefined ? centsToBRLInput(params.maxPriceCents) : "",
  );
  const [priceError, setPriceError] = useState<string | null>(null);
  const lastAppliedPriceRef = useRef(`${params.minPriceCents ?? ""}:${params.maxPriceCents ?? ""}`);
  const minPriceId = useId();
  const maxPriceId = useId();
  const priceErrorId = useId();

  useEffect(() => {
    lastAppliedPriceRef.current = `${params.minPriceCents ?? ""}:${params.maxPriceCents ?? ""}`;
    setMinPriceValue((current) =>
      priceInputMatchesCents(current, params.minPriceCents)
        ? current
        : params.minPriceCents !== undefined
          ? centsToBRLInput(params.minPriceCents)
          : "",
    );
    setMaxPriceValue((current) =>
      priceInputMatchesCents(current, params.maxPriceCents)
        ? current
        : params.maxPriceCents !== undefined
          ? centsToBRLInput(params.maxPriceCents)
          : "",
    );
    setPriceError(null);
  }, [params]);

  function navigate(patch: Partial<ListProductsParams>) {
    const next: ListProductsParams = { ...optimisticParams, ...patch, page: 1 };
    const href = buildCatalogHref(next, {});
    startTransition(() => {
      addOptimisticParams({ ...patch, page: 1 });
      router.replace(href, { scroll: false });
    });
  }

  function toggleTag(slug: string) {
    const current = optimisticParams.tags ?? [];
    const next = current.includes(slug)
      ? current.filter((item) => item !== slug)
      : [...current, slug];
    navigate({ tags: next.length > 0 ? next : undefined });
  }

  function toggleSize(size: ProductSizeType) {
    const current = optimisticParams.sizes ?? [];
    const next = PRODUCT_SIZE_TYPES.filter((item) =>
      item === size ? !current.includes(size) : current.includes(item),
    );
    navigate({ sizes: next.length > 0 ? next : undefined });
  }

  function applyPrice() {
    const minTrimmed = minPriceValue.trim();
    const maxTrimmed = maxPriceValue.trim();

    let minPriceCents: number | undefined;
    if (minTrimmed) {
      const parsed = parseBRLToCents(minTrimmed);
      if (parsed === null || parsed > MAX_PRICE_CENTS) {
        setPriceError("Informe os preços em reais, ex.: 65,00.");
        return;
      }
      minPriceCents = parsed;
    }

    let maxPriceCents: number | undefined;
    if (maxTrimmed) {
      const parsed = parseBRLToCents(maxTrimmed);
      if (parsed === null || parsed > MAX_PRICE_CENTS) {
        setPriceError("Informe os preços em reais, ex.: 65,00.");
        return;
      }
      maxPriceCents = parsed;
    }

    if (
      minPriceCents !== undefined &&
      maxPriceCents !== undefined &&
      minPriceCents > maxPriceCents
    ) {
      setPriceError("O preço mínimo não pode ser maior que o máximo.");
      return;
    }

    const nextKey = `${minPriceCents ?? ""}:${maxPriceCents ?? ""}`;
    setPriceError(null);
    if (nextKey === lastAppliedPriceRef.current) return;
    lastAppliedPriceRef.current = nextKey;
    navigate({ minPriceCents, maxPriceCents });
  }

  function handlePriceSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyPrice();
  }

  function handlePriceKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      applyPrice();
    }
  }

  function handlePriceBlur(event: React.FocusEvent<HTMLFormElement>) {
    const nextFocus = event.relatedTarget;
    if (nextFocus instanceof Node && event.currentTarget.contains(nextFocus)) return;
    applyPrice();
  }

  const activeTags = optimisticParams.tags ?? [];
  const activeSizes = optimisticParams.sizes ?? [];

  return (
    <div
      aria-busy={pending || undefined}
      className={cn("flex flex-col gap-5", pending && "opacity-75 transition-opacity")}
    >
      <fieldset className="flex flex-col gap-0.5">
        <legend className="mb-1 font-display text-base font-black font-soft text-dea-blue">
          Categorias
        </legend>
        {tags.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <label key={tag.id} className="relative flex max-w-full">
                <input
                  type="checkbox"
                  checked={activeTags.includes(tag.slug)}
                  onChange={() => toggleTag(tag.slug)}
                  className={chipInputClasses}
                />
                <span className={chipClasses}>{tag.name}</span>
              </label>
            ))}
          </div>
        ) : (
          !tagsUnavailable && (
            <p className="text-sm text-dea-muted">Nenhuma categoria disponível.</p>
          )
        )}
        {tagsUnavailable && (
          <p className="text-sm text-dea-muted">
            Filtros por categoria temporariamente indisponíveis.
          </p>
        )}
      </fieldset>

      <hr className="border-dea-line" />

      <fieldset className="flex flex-col gap-0.5">
        <legend className="mb-1 font-display text-base font-black font-soft text-dea-blue">
          Tamanhos
        </legend>
        <div className="grid grid-cols-3 gap-1">
          {PRODUCT_SIZE_TYPES.map((size) => (
            <label key={size} className="relative flex">
              <input
                type="checkbox"
                checked={activeSizes.includes(size)}
                onChange={() => toggleSize(size)}
                className={chipInputClasses}
              />
              <span className={cn(chipClasses, "px-1")}>{formatSizeLabel(size)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <hr className="border-dea-line" />

      <form
        onSubmit={handlePriceSubmit}
        onBlur={handlePriceBlur}
        noValidate
        className="flex flex-col gap-2"
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-display text-base font-black font-soft text-dea-blue">
            Preço (R$)
          </legend>
          <div className="grid grid-cols-2 gap-2">
            <label
              htmlFor={minPriceId}
              className="flex flex-col gap-1 text-xs font-semibold text-dea-muted"
            >
              De
              <input
                id={minPriceId}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={minPriceValue}
                onChange={(event) => setMinPriceValue(event.target.value)}
                onKeyDown={handlePriceKeyDown}
                placeholder="0,00"
                aria-invalid={priceError ? true : undefined}
                aria-describedby={priceError ? priceErrorId : undefined}
                className={cn(controlClasses, "px-2")}
              />
            </label>
            <label
              htmlFor={maxPriceId}
              className="flex flex-col gap-1 text-xs font-semibold text-dea-muted"
            >
              Até
              <input
                id={maxPriceId}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={maxPriceValue}
                onChange={(event) => setMaxPriceValue(event.target.value)}
                onKeyDown={handlePriceKeyDown}
                placeholder="999,00"
                aria-invalid={priceError ? true : undefined}
                aria-describedby={priceError ? priceErrorId : undefined}
                className={cn(controlClasses, "px-2")}
              />
            </label>
          </div>
          {priceError && (
            <p id={priceErrorId} role="alert" className="text-xs text-dea-heart">
              {priceError}
            </p>
          )}
        </fieldset>
      </form>

      <hr className="border-dea-line" />

      <label className={checkboxLabelClasses}>
        <input
          type="checkbox"
          checked={Boolean(optimisticParams.inStock)}
          onChange={() => navigate({ inStock: optimisticParams.inStock ? undefined : true })}
          className="size-4 shrink-0 accent-dea-blue"
        />
        <span>Somente em estoque</span>
      </label>
    </div>
  );
}
