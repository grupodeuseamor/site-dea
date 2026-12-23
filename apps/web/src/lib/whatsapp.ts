import { WHATSAPP_NUMBER } from "@/config/contact";
import { formatCentsToBRL } from "@/lib/formatters";
import type { ProductSizeType } from "@/types/product";

export interface OrderLine {
  name: string;
  size?: ProductSizeType;
  quantity: number;
  /** Preço unitário em centavos. */
  priceCents: number;
}

/** Troca o espaço não separável do Intl por espaço comum, para o texto ficar limpo no WhatsApp. */
const money = (cents: number) => formatCentsToBRL(cents).replace(/\u00a0/g, " ");

/** Monta a mensagem de pedido enviada pelo WhatsApp. Função pura: mesma entrada, mesmo texto. */
export function buildWhatsAppOrderMessage(lines: OrderLine[], totalCents: number): string {
  const items = lines.map((line) => {
    const showSize = line.size !== undefined && line.size !== "UNICO";
    const name = showSize ? `${line.name} (Tam. ${line.size})` : line.name;
    return `- ${name} (${line.quantity}x) - ${money(line.priceCents * line.quantity)}`;
  });
  return [
    "Oi! Vim pelo site e gostaria de comprar:",
    "",
    ...items,
    "",
    "----------",
    "",
    `Minha compra deu ${money(totalCents)}.`,
    "Podem reservar pra mim?",
  ].join("\n");
}

/**
 * Link api.whatsapp.com/send com a mensagem codificada (\n vira %0A).
 * Preserva melhor as quebras de linha no WhatsApp Web e no desktop do que wa.me.
 * Retorna `null` quando não há número configurado (`NEXT_PUBLIC_WHATSAPP_NUMBER`).
 */
export function buildWhatsAppUrl(
  message: string,
  phone: string | undefined = WHATSAPP_NUMBER,
): string | null {
  if (!phone) return null;
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`;
}

/** Corta o texto em `max` caracteres, terminando com "...". */
export function truncateText(text: string, max = 50): string {
  return text.length > max ? `${text.slice(0, max).trimEnd()}...` : text;
}
