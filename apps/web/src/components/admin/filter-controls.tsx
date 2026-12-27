"use client";

import { FunnelX, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Controles dos filtros do admin, com o mesmo comportamento da vitrine. */

export const FILTER_FIELD_CLASS =
  "min-h-11 w-full rounded-xl border border-dea-blue/30 bg-dea-cream px-3 text-base text-dea-ink outline-none placeholder:text-dea-muted focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30";

/** Aplica os filtros pela URL, sem repetir a navegação que já foi pedida. */
export function useFilterNavigation(currentHref: string) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const appliedHref = useRef(currentHref);

  useEffect(() => {
    appliedHref.current = currentHref;
  }, [currentHref]);

  function navigate(href: string) {
    if (href === appliedHref.current) return;
    appliedHref.current = href;
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  }

  return { pending, navigate };
}

interface TextFilterProps {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onApply: () => void;
}

function applyOnEnter(event: React.KeyboardEvent<HTMLInputElement>, onApply: () => void) {
  if (event.key === "Enter") {
    event.preventDefault();
    onApply();
  }
}

/** Campo de texto que aplica no Enter ou ao perder o foco. */
export function TextFilter({
  label,
  value,
  placeholder,
  onChange,
  onApply,
  className,
  inputMode,
}: TextFilterProps & { className?: string; inputMode?: "numeric" }) {
  return (
    <input
      type="text"
      inputMode={inputMode}
      aria-label={label}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onApply}
      onKeyDown={(event) => applyOnEnter(event, onApply)}
      className={cn(FILTER_FIELD_CLASS, className)}
    />
  );
}

export function SearchFilter({ label, value, placeholder, onChange, onApply }: TextFilterProps) {
  return (
    <div className="relative sm:flex-1">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-dea-muted"
      />
      <input
        type="search"
        aria-label={label}
        value={value}
        maxLength={120}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onApply}
        onKeyDown={(event) => applyOnEnter(event, onApply)}
        className={cn(FILTER_FIELD_CLASS, "pl-9")}
      />
    </div>
  );
}

export function ClearFilters({ onClear }: { onClear: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Limpar filtros"
      title="Limpar filtros"
      onClick={onClear}
      className="shrink-0 text-dea-blue"
    >
      <FunnelX aria-hidden="true" />
    </Button>
  );
}
