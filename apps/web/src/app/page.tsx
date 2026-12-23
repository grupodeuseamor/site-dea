import { Suspense } from "react";
import { CatalogFilters } from "@/components/shop/home/CatalogFilters";
import { CatalogPagination } from "@/components/shop/home/CatalogPagination";
import { FeaturedProductHero } from "@/components/shop/home/FeaturedProductHero";
import { ProductGrid } from "@/components/shop/product/ProductGrid";
import { ApiErrorState } from "@/components/shop/shared/ApiErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { SITE_NAME } from "@/config/site";
import { getStoreSettings, listProducts, listTags } from "@/lib/api/catalog";
import {
  hasActiveCatalogFilters,
  parseCatalogSearchParams,
  type RawSearchParams,
} from "@/lib/api/query";

interface HomePageProps {
  searchParams: Promise<RawSearchParams>;
}

function DefaultHero({ notice }: { notice?: string }) {
  return (
    <section aria-labelledby="home-titulo" className="bg-dea-night bg-grain text-dea-sand">
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <h1
          id="home-titulo"
          className="max-w-xl font-display text-4xl font-black font-soft text-dea-cream sm:text-5xl"
        >
          {SITE_NAME}
        </h1>
        <p className="mt-3 max-w-md text-base text-dea-sand sm:text-lg">
          Camisetas, terços e lembranças do Grupo Deus é Amor. Pagamento e retirada no encontro de
          quinta-feira.
        </p>
        {notice && <p className="mt-4 text-sm text-dea-sky">{notice}</p>}
      </div>
    </section>
  );
}

function HeroSkeleton() {
  return (
    <section aria-label="Carregando destaque" className="bg-dea-night bg-grain">
      <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-3/4 bg-dea-sky/20" />
          <Skeleton className="h-6 w-full max-w-md bg-dea-sky/20" />
          <Skeleton className="h-10 w-32 bg-dea-sky/20" />
          <Skeleton className="h-12 w-40 bg-dea-sky/20" />
        </div>
        <Skeleton className="mx-auto aspect-square w-full max-w-sm rounded-2xl bg-dea-sky/20 lg:max-w-none" />
      </div>
    </section>
  );
}

function CatalogSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Carregando produtos…</span>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Skeleton className="h-11 flex-1" />
        <Skeleton className="h-11 w-40" />
        <Skeleton className="h-11 w-36" />
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <li key={index} className="flex flex-col gap-2">
            <Skeleton className="aspect-square w-full rounded-lg" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
          </li>
        ))}
      </ul>
    </div>
  );
}

async function FeaturedHeroSection() {
  const result = await getStoreSettings();

  if (!result.ok) {
    return <DefaultHero notice="Destaque temporariamente indisponível." />;
  }

  if (!result.data.featuredProduct) {
    return <DefaultHero />;
  }

  return (
    <FeaturedProductHero product={result.data.featuredProduct} image={result.data.featuredImage} />
  );
}

async function CatalogSection({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const rawParams = await searchParams;
  const params = parseCatalogSearchParams(rawParams);

  const [productsResult, tagsResult] = await Promise.all([listProducts(params), listTags()]);

  if (!productsResult.ok) {
    return <ApiErrorState />;
  }

  const tags = tagsResult.ok ? tagsResult.data.items : [];

  return (
    <>
      <CatalogFilters tags={tags} params={params} tagsUnavailable={!tagsResult.ok} />
      <ProductGrid
        products={productsResult.data.items}
        hasActiveFilters={hasActiveCatalogFilters(params)}
      />
      <CatalogPagination meta={productsResult.data.meta} params={params} />
    </>
  );
}

export default function HomePage({ searchParams }: HomePageProps) {
  return (
    <main>
      <Suspense fallback={<HeroSkeleton />}>
        <FeaturedHeroSection />
      </Suspense>

      <section
        id="produtos"
        aria-label="Produtos"
        className="mx-auto max-w-5xl scroll-mt-20 px-3 py-8 sm:px-6 sm:py-10"
      >
        <Suspense fallback={<CatalogSkeleton />}>
          <CatalogSection searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
