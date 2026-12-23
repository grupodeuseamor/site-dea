import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatCentsToBRL } from "@/lib/formatters";
import type { FeaturedImage, Product } from "@/types/product";

const ECHO = "Jovens evangelizando jovens evangelizando ";

interface FeaturedProductHeroProps {
  product: Product;
  image?: FeaturedImage | null;
}

/**
 * Faixa de abertura da home com um único produto em destaque vindo de
 * `GET /api/v1/store-settings`.
 */
export function FeaturedProductHero({ product, image }: FeaturedProductHeroProps) {
  const heroImage = image ?? product.images[0] ?? null;

  return (
    <section
      aria-label="Produto em destaque"
      className="relative isolate overflow-hidden bg-dea-night bg-grain text-dea-sand"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 flex flex-col justify-center gap-1 font-display text-5xl leading-none font-black font-soft whitespace-nowrap uppercase text-dea-cream/5 sm:text-7xl"
      >
        <span>{ECHO.repeat(3)}</span>
        <span className="-ml-8">{ECHO.repeat(3)}</span>
        <span>{ECHO.repeat(3)}</span>
      </div>

      <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col items-start gap-4">
          <h1 className="max-w-xl font-display text-4xl font-black font-soft text-dea-cream sm:text-5xl">
            {product.name}
          </h1>
          <p className="max-w-md text-base text-dea-sand sm:text-lg">{product.description}</p>
          <p className="font-display text-4xl font-black font-soft text-dea-cream">
            {formatCentsToBRL(product.priceCents)}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg" variant="secondary" className="text-base">
              <Link href={`/produtos/${product.slug}`}>Ver produto</Link>
            </Button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-sm lg:max-w-none">
          <div className="relative aspect-square overflow-hidden rounded-2xl bg-dea-sand shadow-2xl">
            {heroImage && (
              <Image
                src={heroImage.url}
                alt={heroImage.alt}
                fill
                unoptimized
                loading="eager"
                fetchPriority="high"
                sizes="(min-width: 1024px) 40vw, 90vw"
                className="object-contain p-6"
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
