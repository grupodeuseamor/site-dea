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

      <div className="mx-auto grid max-w-5xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:items-stretch lg:gap-12">
        <div className="flex flex-col items-start gap-4 pt-12 sm:pt-16 lg:justify-center lg:py-16">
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

        <div className="relative mx-auto w-full max-w-sm self-stretch lg:mx-0 lg:max-w-none">
          <div className="relative aspect-square w-full lg:absolute lg:inset-0 lg:aspect-auto">
            {heroImage && (
              <Image
                src={heroImage.url}
                alt={heroImage.alt}
                fill
                unoptimized
                loading="eager"
                fetchPriority="high"
                sizes="(min-width: 1024px) 40vw, 90vw"
                className="object-contain object-bottom"
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
