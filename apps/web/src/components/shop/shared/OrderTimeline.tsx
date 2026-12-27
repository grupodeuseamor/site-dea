import { formatDateTime, ORDER_STATUS_LABELS } from "@/lib/orders";
import { cn } from "@/lib/utils";
import type { OrderEvent, OrderStatus } from "@/types/order";

const FLOW: OrderStatus[] = [
  "AWAITING_VALIDATION",
  "AWAITING_PAYMENT",
  "PAYMENT_CONFIRMED",
  "PREPARING",
  "AWAITING_PICKUP",
  "DELIVERED",
];

interface OrderTimelineProps {
  events: OrderEvent[];
  status: OrderStatus;
}

/** Estágios do pedido em bolinhas ligadas: em coluna no celular, em linha a partir de `sm`. */
export function OrderTimeline({ events, status }: OrderTimelineProps) {
  const reachedAt = new Map(events.map((event) => [event.toStatus, event.createdAt]));
  const cancelled = status === "CANCELLED";
  // Cancelado encerra o fluxo: os estágios que não aconteceram somem.
  const steps: OrderStatus[] = cancelled
    ? [...FLOW.filter((step) => reachedAt.has(step)), "CANCELLED"]
    : FLOW;

  return (
    <ol aria-label="Andamento do pedido" className="flex flex-col sm:flex-row">
      {steps.map((step, index) => {
        const time = reachedAt.get(step);
        const next = steps[index + 1];
        const current = step === status;

        return (
          <li
            key={step}
            aria-current={current ? "step" : undefined}
            className="relative flex gap-3 pb-4 last:pb-0 sm:min-w-0 sm:flex-1 sm:flex-col sm:items-center sm:gap-2 sm:pb-0 sm:text-center"
          >
            {next && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-4 bottom-0 left-2 w-0.5 -translate-x-1/2 sm:top-2 sm:bottom-auto sm:left-1/2 sm:h-0.5 sm:w-full sm:translate-x-0 sm:-translate-y-1/2",
                  reachedAt.has(next) ? "bg-dea-blue" : "bg-dea-line",
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                "relative size-4 shrink-0 rounded-full border-2",
                time ? "border-dea-blue bg-dea-blue" : "border-dea-line bg-dea-cream",
                current && "ring-4 ring-dea-blue/30",
                step === "CANCELLED" && "border-dea-heart bg-dea-heart ring-dea-heart/30",
              )}
            />
            <span className="flex flex-col leading-tight sm:px-1">
              <span
                className={cn(
                  "text-sm sm:text-xs",
                  time ? "font-semibold text-dea-ink" : "text-dea-muted",
                )}
              >
                {ORDER_STATUS_LABELS[step]}
              </span>
              {time ? (
                <time dateTime={time} className="text-xs text-dea-muted">
                  {formatDateTime(time)}
                </time>
              ) : (
                <span className="sr-only">pendente</span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
