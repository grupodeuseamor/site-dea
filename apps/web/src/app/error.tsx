"use client";

import { AlertCircle } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[app] Erro inesperado na rota:", error);
  }, [error]);

  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16 text-center">
      <AlertCircle className="size-10 text-dea-heart" aria-hidden="true" />
      <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Algo deu errado</h1>
      <p className="text-base text-dea-muted">
        Não foi possível carregar esta página agora. Tente novamente em instantes.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button type="button" onClick={() => retry()}>
          Tentar novamente
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Voltar ao início</Link>
        </Button>
      </div>
    </main>
  );
}
