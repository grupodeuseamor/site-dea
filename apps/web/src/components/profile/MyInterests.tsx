"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatCentsToBRL, formatSizeLabel } from "@/lib/formatters";
import { useWishlist } from "@/lib/use-wishlist";
import type { WishlistItem } from "@/types/wishlist";

function InterestRow({
  item,
  onRemove,
}: {
  item: WishlistItem;
  onRemove: (id: string) => Promise<string | null>;
}) {
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRemove() {
    setRemoving(true);
    const message = await onRemove(item.productSizeId);
    // Sem erro, a linha sai da lista.
    if (message) {
      setError(message);
      setRemoving(false);
    }
  }

  return (
    <li className="flex gap-3 rounded-xl border border-dea-sand bg-dea-cream p-4">
      <div className="relative size-16 shrink-0 overflow-hidden rounded-sm bg-dea-sand">
        {item.image && (
          <Image
            src={item.image}
            alt={item.imageAlt}
            fill
            unoptimized
            sizes="64px"
            className="object-cover"
          />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="font-semibold text-dea-ink">
          <Link
            href={`/produtos/${item.slug}`}
            className="outline-none hover:underline focus-visible:underline"
          >
            {item.name}
          </Link>
        </h3>
        <p className="text-sm text-dea-muted">
          {item.size !== "UNICO" && `Tam. ${formatSizeLabel(item.size)} · `}
          {item.quantity} un. · {formatCentsToBRL(item.priceCents)}
        </p>
        {item.available ? (
          <p className="text-sm font-semibold text-dea-good">Voltou! Já dá para comprar.</p>
        ) : (
          <p className="text-sm text-dea-muted">Aguardando reposição.</p>
        )}
        {error && (
          <p role="alert" className="text-sm text-dea-heart">
            {error}
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => void handleRemove()}
          disabled={removing}
          aria-label={`Remover ${item.name} dos interesses`}
        >
          Remover
        </Button>
      </div>
    </li>
  );
}

export function MyInterests({ userId }: { userId: string }) {
  const { items, loading, error, load, remove } = useWishlist(userId);

  return (
    <section aria-labelledby="meus-interesses-titulo" className="flex flex-col gap-3">
      <h2 id="meus-interesses-titulo" className="sr-only">
        Meus interesses
      </h2>

      {items.length > 0 && (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <InterestRow key={item.productSizeId} item={item} onRemove={remove} />
          ))}
        </ul>
      )}

      {loading && (
        <p role="status" className="text-base text-dea-muted">
          Carregando interesses…
        </p>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-base text-dea-heart">{error}</p>
          <Button type="button" variant="outline" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {!loading && !error && items.length === 0 && (
        <p className="text-base text-dea-muted">
          Você ainda não marcou interesse em nenhum produto esgotado.
        </p>
      )}
    </section>
  );
}
