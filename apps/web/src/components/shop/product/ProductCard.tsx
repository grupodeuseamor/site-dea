import Image from "next/image";
import Link from "next/link";
import { Pin } from "@/components/decor/Pin";
import { formatCentsToBRL } from "@/lib/formatters";
import type { Product } from "@/types/product";

interface ProductCardProps {
  product: Product;
}

/**
 * Card de produto como uma foto presa no mural: imagem, nome, preço e status de estoque,
 * levando à página de Detalhes. A inclinação e a cor do alfinete alternam pela posição
 * do `li` (`group/item`) na grade.
 */
export function ProductCard({ product }: ProductCardProps) {
  const image = product.images[0];
  const isAvailable = product.sizes.some((size) => size.available);

  return (
    <article className="relative flex h-full -rotate-1 flex-col bg-dea-cream p-2 shadow-paper transition-transform group-even/item:rotate-1 focus-within:rotate-0 focus-within:ring-3 focus-within:ring-dea-blue/50 hover:rotate-0 motion-reduce:transition-none">
      <Pin className="-top-1.5 left-1/2 -translate-x-1/2 group-even/item:bg-dea-blue" />
      <div className="relative aspect-square overflow-hidden bg-dea-sand">
        {image && (
          <Image
            src={image.url}
            alt={image.alt}
            fill
            unoptimized
            sizes="(min-width: 640px) 33vw, 100vw"
            className="object-cover"
          />
        )}
        {!isAvailable && (
          <span className="absolute top-2 left-2 rounded-full bg-dea-cream px-3 py-1 text-xs font-semibold tracking-wider text-dea-heart uppercase">
            Esgotado
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1 px-1 pt-3 pb-1">
        <h3 className="font-display text-base leading-tight font-bold font-soft text-dea-text sm:text-lg">
          <Link
            href={`/produtos/${product.slug}`}
            className="outline-none after:absolute after:inset-0 focus-visible:underline"
          >
            {product.name}
          </Link>
        </h3>
        <p className="font-display text-xl font-black font-soft text-dea-blue">
          {formatCentsToBRL(product.priceCents)}
        </p>
      </div>
    </article>
  );
}
