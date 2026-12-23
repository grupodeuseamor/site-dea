import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductDetails } from "@/components/shop/product/ProductDetails";
import { ApiErrorState } from "@/components/shop/shared/ApiErrorState";
import { SITE_NAME } from "@/config/site";
import { getProductBySlug, listProducts } from "@/lib/api/catalog";

const PLACEHOLDER_SLUG = "__placeholder__";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

/** Rota bloqueante: garante HTTP 404 real para slug inválido. */
export const instant = false;

export async function generateStaticParams() {
  const result = await listProducts({ page: 1, pageSize: 50 });
  if (!result.ok || result.data.items.length === 0) {
    // Cache Components exige ao menos um parâmetro; o placeholder renderiza notFound().
    return [{ slug: PLACEHOLDER_SLUG }];
  }
  return result.data.items.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (slug === PLACEHOLDER_SLUG) {
    return { title: `Produto não encontrado · ${SITE_NAME}` };
  }

  const result = await getProductBySlug(slug);
  if (!result.ok) {
    return {
      title: result.kind === "not_found" ? `Produto não encontrado · ${SITE_NAME}` : SITE_NAME,
    };
  }

  return {
    title: `${result.data.name} · ${SITE_NAME}`,
    description: result.data.description,
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  if (slug === PLACEHOLDER_SLUG) {
    notFound();
  }

  const result = await getProductBySlug(slug);
  if (!result.ok) {
    if (result.kind === "not_found") {
      notFound();
    }

    return (
      <main className="mx-auto flex max-w-4xl flex-col gap-4 px-3 pt-2 pb-10 sm:px-4">
        <Link
          href="/"
          className="-ml-2 inline-flex min-h-11 w-fit items-center gap-1 rounded-lg px-2 text-sm font-semibold text-dea-blue outline-none focus-visible:ring-3 focus-visible:ring-dea-blue/50"
        >
          <ChevronLeft className="size-5" aria-hidden="true" /> Voltar ao catálogo
        </Link>
        <ApiErrorState title="Não foi possível carregar este produto" showHomeLink />
      </main>
    );
  }

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 px-3 pt-2 pb-10 sm:px-4">
      <Link
        href="/"
        className="-ml-2 inline-flex min-h-11 w-fit items-center gap-1 rounded-lg px-2 text-sm font-semibold text-dea-blue outline-none focus-visible:ring-3 focus-visible:ring-dea-blue/50"
      >
        <ChevronLeft className="size-5" aria-hidden="true" /> Voltar ao catálogo
      </Link>
      <ProductDetails product={result.data} />
    </main>
  );
}
