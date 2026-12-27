"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { refreshCatalogAction } from "@/app/actions";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { WHATSAPP_NUMBER } from "@/config/contact";
import { authFetch } from "@/lib/api/browser";
import { buildLoginPageHref } from "@/lib/auth";
import { digitsOnly, formatPhone } from "@/lib/br-format";
import { readProblemDetails } from "@/lib/problem-details";
import type { CartItem } from "@/types/cart";
import type { Order } from "@/types/order";

interface CheckoutActionsProps {
  items: CartItem[];
  onPlaced: (order: Order) => void;
}

const GENERIC_ERROR = "Não foi possível confirmar o pedido. Tente novamente.";

/** `randomUUID` só existe em contexto seguro (HTTPS ou localhost). */
function createRequestId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (digit) => {
    const random = crypto.getRandomValues(new Uint8Array(1))[0] ?? 0;
    return (Number(digit) ^ (random & (15 >> (Number(digit) / 4)))).toString(16);
  });
}

export function CheckoutActions({ items, onPlaced }: CheckoutActionsProps) {
  const { user, loading, updateProfile } = useAuth();
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Mesmo carrinho reenviado usa o mesmo id: a API não duplica o pedido.
  const request = useRef<{ signature: string; id: string } | null>(null);

  if (!WHATSAPP_NUMBER) {
    return (
      <p role="note" className="rounded-md bg-dea-cream p-3 text-base text-dea-muted">
        O pedido pelo site está indisponível no momento. Fale com a gente no encontro de
        quinta-feira.
      </p>
    );
  }

  if (loading) {
    return (
      <Button size="lg" disabled>
        Carregando…
      </Button>
    );
  }

  if (!user) {
    return (
      <Button asChild size="lg">
        <Link href={buildLoginPageHref("/carrinho")}>Entrar para confirmar</Link>
      </Button>
    );
  }

  const needsPhone = !user.phone;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setError(null);

    const digits = digitsOnly(phone);
    if (needsPhone && !/^\d{10,11}$/.test(digits)) {
      setError("Informe o telefone com DDD.");
      return;
    }

    setSending(true);
    try {
      if (needsPhone) {
        const saved = await updateProfile({
          name: user.name,
          phone: digits,
          address: user.address,
        });
        if (!saved.ok) {
          setError(saved.message ?? GENERIC_ERROR);
          return;
        }
      }

      const lines = items.map((item) => ({
        productSizeId: item.productSizeId,
        quantity: item.quantity,
        unitPriceCents: item.priceCents,
      }));
      const signature = JSON.stringify(lines);
      if (request.current?.signature !== signature) {
        request.current = { signature, id: createRequestId() };
      }

      const response = await authFetch("/orders", {
        method: "POST",
        body: { clientRequestId: request.current.id, items: lines },
      });
      if (!response.ok) {
        const problem = await readProblemDetails(response);
        setError(
          response.status === 401
            ? "Sua sessão expirou. Entre novamente."
            : (problem.detail ?? GENERIC_ERROR),
        );
        return;
      }

      onPlaced((await response.json()) as Order);
      void refreshCatalogAction().catch(() => {});
    } catch {
      setError(GENERIC_ERROR);
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-2">
      {needsPhone && (
        <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
          Seu telefone (com DDD)
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={phone}
            onChange={(event) => setPhone(formatPhone(event.target.value))}
            className="min-h-11 rounded-lg border border-dea-line bg-dea-cream px-3 text-base font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
          />
        </label>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-dea-cream p-3 text-sm text-dea-heart">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={sending}>
        {sending && <Loader2 aria-hidden="true" className="animate-spin" />}
        {sending ? "Confirmando…" : "Confirmar pedido"}
      </Button>
    </form>
  );
}
