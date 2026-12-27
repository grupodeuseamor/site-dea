"use client";

import { useCallback, useEffect, useState } from "react";
import { refreshCatalogAction } from "@/app/actions";
import { OrderTimeline } from "@/components/shop/shared/OrderTimeline";
import { Button } from "@/components/ui/button";
import { authFetch } from "@/lib/api/browser";
import { formatCentsToBRL, formatSizeLabel } from "@/lib/formatters";
import { canCustomerCancel, formatDateTime, ORDER_STATUS_LABELS, PICKUP_INFO } from "@/lib/orders";
import { readProblemDetails } from "@/lib/problem-details";
import type { Order } from "@/types/order";
import type { PaginatedResponse } from "@/types/product";

const LOAD_ERROR = "Não foi possível carregar os pedidos.";

function CancelOrder({ order, onCancelled }: { order: Order; onCancelled: (o: Order) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < 5) {
      setError("Explique o motivo do cancelamento (mínimo de 5 caracteres).");
      return;
    }
    setError(null);
    setSending(true);
    try {
      const response = await authFetch(`/orders/${order.id}/cancel`, {
        method: "POST",
        body: { reason: reason.trim() },
      });
      if (!response.ok) {
        const problem = await readProblemDetails(response);
        setError(problem.detail ?? "Não foi possível cancelar o pedido.");
        return;
      }
      onCancelled((await response.json()) as Order);
      void refreshCatalogAction().catch(() => {});
    } catch {
      setError("Não foi possível cancelar o pedido.");
    } finally {
      setSending(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" className="self-start" onClick={() => setOpen(true)}>
        Cancelar pedido
      </Button>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
        Motivo do cancelamento
        <textarea
          value={reason}
          maxLength={500}
          rows={3}
          onChange={(event) => setReason(event.target.value)}
          className="rounded-lg border border-dea-line bg-dea-paper p-3 text-base font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-dea-heart">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={sending}>
          {sending ? "Cancelando…" : "Confirmar cancelamento"}
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
          Voltar
        </Button>
      </div>
    </form>
  );
}

function OrderCard({ order, onCancelled }: { order: Order; onCancelled: (o: Order) => void }) {
  const { cancellation } = order;
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-dea-sand bg-dea-cream p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-dea-ink">
          Pedido #{order.number}
          <span className="ml-2 text-sm font-normal text-dea-muted">
            {formatDateTime(order.createdAt)}
          </span>
        </h3>
        <span className="rounded-sm bg-dea-sand px-2 py-1 text-sm font-semibold text-dea-blue">
          {ORDER_STATUS_LABELS[order.status]}
        </span>
      </div>

      <OrderTimeline events={order.events} status={order.status} />

      <ul className="flex flex-col gap-1 text-sm text-dea-text">
        {order.items.map((item) => (
          <li key={item.id} className="flex justify-between gap-3">
            <span>
              {item.quantity}x {item.productName}
              {item.size !== "UNICO" && ` (${formatSizeLabel(item.size)})`}
            </span>
            <span className="tabular-nums">
              {formatCentsToBRL(item.unitPriceCents * item.quantity)}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-right font-semibold text-dea-blue">
        Total: {formatCentsToBRL(order.totalCents)}
      </p>

      {order.status === "AWAITING_PICKUP" && (
        <p className="text-sm text-dea-ink">Retire na {PICKUP_INFO}.</p>
      )}

      {cancellation && (
        <div className="rounded-lg bg-dea-heart/10 p-3 text-sm text-dea-ink">
          <p className="font-semibold">
            Pedido cancelado {cancellation.by === "CUSTOMER" ? "por você" : "pelo DÉA"} em{" "}
            {formatDateTime(cancellation.at)}
          </p>
          <p>Motivo: {cancellation.reason}</p>
          {cancellation.refundedAt && (
            <p>Pagamento estornado em {formatDateTime(cancellation.refundedAt)}.</p>
          )}
        </div>
      )}

      {canCustomerCancel(order.status) && <CancelOrder order={order} onCancelled={onCancelled} />}
    </li>
  );
}

export function MyOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async (nextPage: number) => {
    setLoading(true);
    setError(null);
    try {
      const response = await authFetch(`/orders?page=${nextPage}&pageSize=10`);
      if (!response.ok) {
        setError(LOAD_ERROR);
        return;
      }
      const data = (await response.json()) as PaginatedResponse<Order>;
      setOrders((current) => (nextPage === 1 ? data.items : [...current, ...data.items]));
      setPage(nextPage);
      setTotalPages(data.meta.totalPages);
    } catch {
      setError(LOAD_ERROR);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(1);
  }, [loadPage]);

  function replaceOrder(updated: Order) {
    setOrders((current) => current.map((order) => (order.id === updated.id ? updated : order)));
  }

  return (
    <section aria-labelledby="meus-pedidos-titulo" className="flex flex-col gap-3">
      <h2 id="meus-pedidos-titulo" className="sr-only">
        Meus pedidos
      </h2>

      {orders.length > 0 && (
        <ul className="flex flex-col gap-3">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} onCancelled={replaceOrder} />
          ))}
        </ul>
      )}

      {loading && (
        <p role="status" className="text-base text-dea-muted">
          Carregando pedidos…
        </p>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-base text-dea-heart">{error}</p>
          <Button type="button" variant="outline" onClick={() => void loadPage(page + 1)}>
            Tentar novamente
          </Button>
        </div>
      )}
      {!loading && !error && orders.length === 0 && (
        <p className="text-base text-dea-muted">Você ainda não fez nenhum pedido.</p>
      )}
      {!loading && !error && page < totalPages && (
        <Button type="button" variant="outline" onClick={() => void loadPage(page + 1)}>
          Ver mais pedidos
        </Button>
      )}
    </section>
  );
}
