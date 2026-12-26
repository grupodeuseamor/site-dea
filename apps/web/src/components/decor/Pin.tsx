import { cn } from "@/lib/utils";

/** Alfinete-bolinha: vermelho por padrão; troque a cor com `bg-dea-blue`. */
export function Pin({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-10 size-3.5 rounded-full bg-dea-heart shadow-sm",
        className,
      )}
    />
  );
}
