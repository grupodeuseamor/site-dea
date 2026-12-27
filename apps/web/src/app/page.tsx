import { Suspense } from "react";
import { EchoWords } from "@/components/decor/EchoWords";
import { Pin } from "@/components/decor/Pin";
import { CatalogClearFiltersButton } from "@/components/shop/home/CatalogClearFiltersButton";
import { CatalogFilterSidebar } from "@/components/shop/home/CatalogFilterSidebar";
import { CatalogPagination } from "@/components/shop/home/CatalogPagination";
import { CatalogSearch } from "@/components/shop/home/CatalogSearch";
import { CatalogToolbar } from "@/components/shop/home/CatalogToolbar";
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
    <section
      aria-labelledby="home-titulo"
      className="relative isolate overflow-hidden bg-dea-blue bg-grain text-dea-sand"
    >
      <EchoWords phrase="Jovens evangelizando jovens evangelizando" />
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
        {notice && <p className="mt-4 text-base text-dea-cream">{notice}</p>}
      </div>
    </section>
  );
}

function HeroSkeleton() {
  return (
    <section aria-label="Carregando destaque" className="bg-dea-blue bg-grain">
      <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-3/4 bg-dea-sky/20" />
          <Skeleton className="h-6 w-full max-w-md bg-dea-sky/20" />
          <Skeleton className="h-10 w-32 bg-dea-sky/20" />
          <Skeleton className="h-12 w-40 bg-dea-sky/20" />
        </div>
        <Skeleton className="mx-auto aspect-square w-full max-w-sm rounded-sm bg-dea-sky/20" />
      </div>
    </section>
  );
}

function CatalogSkeleton() {
  return (
    <div role="status" className="grid gap-6 lg:grid-cols-4 lg:gap-8">
      <span className="sr-only">Carregando produtos…</span>
      <div className="hidden flex-col gap-4 lg:flex">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
      <div className="flex flex-col gap-4 lg:col-span-3">
        <div className="flex flex-col-reverse gap-3 lg:flex-row lg:items-end lg:gap-4">
          <div className="flex w-full min-w-0 lg:w-auto lg:flex-1">
            <Skeleton className="h-11 w-full" />
          </div>
          <div className="flex flex-wrap items-end justify-end gap-2">
            <Skeleton className="h-11 w-28 lg:hidden" />
            <Skeleton className="h-11 w-36" />
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <li key={index} className="flex flex-col gap-2">
              <Skeleton className="aspect-square w-full rounded-sm" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/3" />
            </li>
          ))}
        </ul>
      </div>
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
  const tagsUnavailable = !tagsResult.ok;

  return (
    <div className="grid gap-6 lg:grid-cols-4 lg:gap-8">
      <aside className="hidden lg:col-span-1 lg:block" aria-label="Filtros do catálogo">
        <div className="relative bg-dea-cream p-4 shadow-paper lg:sticky lg:top-24">
          <Pin className="-top-1.5 left-1/2 -translate-x-1/2 bg-dea-blue" />
          <div className="mb-4 flex min-h-11 items-center justify-between gap-2">
            <h2 className="font-display text-xl font-black font-soft text-dea-blue">Filtros</h2>
            {hasActiveCatalogFilters({ ...params, search: undefined }) && (
              <CatalogClearFiltersButton params={params} />
            )}
          </div>
          <CatalogFilterSidebar tags={tags} params={params} tagsUnavailable={tagsUnavailable} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col lg:col-span-3">
        <div className="mb-4 flex flex-col-reverse gap-3 lg:flex-row lg:items-end lg:gap-4">
          <CatalogSearch params={params} />
          <CatalogToolbar
            tags={tags}
            params={params}
            tagsUnavailable={tagsUnavailable}
            resultCount={productsResult.data.meta.total}
          />
        </div>
        <ProductGrid
          products={productsResult.data.items}
          hasActiveFilters={hasActiveCatalogFilters(params)}
        />
        <CatalogPagination meta={productsResult.data.meta} params={params} />
      </div>
    </div>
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
