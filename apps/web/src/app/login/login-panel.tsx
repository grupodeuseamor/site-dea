"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { WashiTape } from "@/components/decor/WashiTape";
import { ProviderIcon } from "@/components/icons/ProviderIcon";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { buildLoginUrl, getAuthErrorMessage, sanitizeReturnTo } from "@/lib/auth";

export function LoginPanel() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading } = useAuth();

  const returnTo = sanitizeReturnTo(searchParams.get("returnTo"));
  const errorMessage = getAuthErrorMessage(searchParams.get("erro"));
  const loginUrl = buildLoginUrl(returnTo);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  return (
    <section
      aria-labelledby="login-titulo"
      className="paper-sheet relative w-full py-8 pr-5 pl-12 sm:pr-8"
    >
      <WashiTape className="top-0 left-1/2 -translate-x-1/2 -translate-y-1/2" />
      <h1 id="login-titulo" className="font-display text-3xl font-black font-soft text-dea-blue">
        Entrar
      </h1>
      <p className="mt-2 text-base text-dea-muted">
        Use sua conta do Google para entrar no site do Grupo Deus é Amor.
      </p>

      {errorMessage && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-dea-heart/40 bg-dea-heart/10 p-3 text-sm font-medium text-dea-heart"
        >
          {errorMessage}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-3">
        {loading ? (
          <p role="status" className="text-sm text-dea-muted">
            Verificando sua sessão…
          </p>
        ) : user ? (
          <p role="status" className="text-sm text-dea-muted">
            Você já está logado. Redirecionando…
          </p>
        ) : loginUrl ? (
          <Button asChild size="lg" className="w-full">
            <a href={loginUrl}>
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-dea-cream"
              >
                <ProviderIcon provider="GOOGLE" className="size-5" />
              </span>
              Entrar com Google
            </a>
          </Button>
        ) : (
          <p
            role="alert"
            className="rounded-lg border border-dea-line bg-dea-paper p-3 text-sm text-dea-muted"
          >
            O login está indisponível no momento porque a API pública não está configurada.
          </p>
        )}
      </div>
    </section>
  );
}
