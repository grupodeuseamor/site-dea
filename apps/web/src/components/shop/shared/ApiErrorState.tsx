import { AlertCircle } from "lucide-react";
import Link from "next/link";
import { RetryButton } from "@/components/shop/shared/RetryButton";
import { Button } from "@/components/ui/button";

interface ApiErrorStateProps {
  title?: string;
  description?: string;
  showHomeLink?: boolean;
}

/** Estado amigável exibido quando a API do catálogo está indisponível (sem fallback silencioso). */
export function ApiErrorState({
  title = "Não foi possível carregar os produtos",
  description = "A loja está temporariamente indisponível. Tente novamente em instantes ou fale com a gente no encontro de quinta-feira.",
  showHomeLink = false,
}: ApiErrorStateProps) {
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-xl border border-dea-line bg-dea-cream p-6 text-center shadow-sm sm:p-8"
    >
      <AlertCircle className="size-10 text-dea-heart" aria-hidden="true" />
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-black font-soft text-dea-blue">{title}</h2>
        <p className="text-sm text-dea-muted sm:text-base">{description}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <RetryButton />
        {showHomeLink && (
          <Button asChild variant="outline">
            <Link href="/">Voltar ao início</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
