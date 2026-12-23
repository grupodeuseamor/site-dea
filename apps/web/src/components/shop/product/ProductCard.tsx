import Image from "next/image";
import Link from "next/link";
import { formatCentsToBRL } from "@/lib/formatters";
import type { Product } from "@/types/product";

interface ProductCardProps {
  product: Product;
}

/**
 * Card MODELO de produto (template). Estrutura mínima e funcional:
 * imagem, nome, preço e status de estoque, levando à página de Detalhes.
 * TODO: detalhamento visual a cargo de outro membro da equipe.
 */
export function ProductCard({ product }: ProductCardProps) {
  const image = product.images[0];
  const isAvailable = product.sizes.some((size) => size.available);

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-lg border border-dea-line bg-dea-cream">
      <div className="relative aspect-square bg-dea-sand">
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
          <span className="absolute top-2 left-2 rounded-sm bg-dea-muted px-2 py-0.5 text-xs font-semibold text-dea-cream">
            Esgotado
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1 p-3">
        <h3 className="font-semibold text-dea-ink">
          <Link
            href={`/produtos/${product.slug}`}
            className="outline-none after:absolute after:inset-0 focus-visible:underline"
          >
            {product.name}
          </Link>
        </h3>
        <p className="font-display font-black font-soft text-dea-blue">
          {formatCentsToBRL(product.priceCents)}
        </p>
      </div>
    </article>
  );
}
