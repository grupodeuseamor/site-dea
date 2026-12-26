import Image from "next/image";
import Link from "next/link";
import { EchoWords } from "@/components/decor/EchoWords";
import { Polaroid } from "@/components/decor/Polaroid";
import { PriceSeal } from "@/components/decor/PriceSeal";
import { Button } from "@/components/ui/button";
import { formatCentsToBRL } from "@/lib/formatters";
import type { FeaturedImage, Product } from "@/types/product";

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
      className="relative isolate overflow-hidden bg-dea-blue bg-grain text-dea-sand"
    >
      <EchoWords phrase="Jovens evangelizando jovens evangelizando" />

      <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col items-start gap-4">
          <h1 className="max-w-xl font-display text-4xl font-black font-soft text-dea-cream sm:text-6xl">
            {product.name}
          </h1>
          <p className="max-w-md text-base text-dea-sand sm:text-lg">{product.description}</p>
          <Button asChild size="lg" variant="secondary" className="text-base">
            <Link href={`/produtos/${product.slug}`}>Ver produto</Link>
          </Button>
        </div>

        <div className="relative mx-auto w-full max-w-72 sm:max-w-80 lg:mr-6">
          <Polaroid className="rotate-2 pb-8 sm:pb-8">
            <div className="relative aspect-square w-full bg-dea-sand">
              {heroImage && (
                <Image
                  src={heroImage.url}
                  alt={heroImage.alt}
                  fill
                  unoptimized
                  loading="eager"
                  fetchPriority="high"
                  sizes="(min-width: 640px) 320px, 288px"
                  className="object-contain object-bottom"
                />
              )}
            </div>
          </Polaroid>
          <PriceSeal className="absolute -top-6 -right-6 z-20 sm:-right-10">
            {formatCentsToBRL(product.priceCents)}
          </PriceSeal>
        </div>
      </div>
    </section>
  );
}
