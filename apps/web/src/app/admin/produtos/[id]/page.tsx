import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductEditManager } from "@/components/admin/ProductEditManager";
import { ApiErrorState } from "@/components/shop/shared/ApiErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { getAdminProductById, listAdminTags } from "@/lib/api/admin";

interface AdminEditProductPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Rota administrativa dinâmica: garante HTTP 404 real para ID inválido. */
export const instant = false;

async function EditProductSection({ params, searchParams }: AdminEditProductPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const [productResult, tagsResult] = await Promise.all([
    getAdminProductById(id),
    listAdminTags({ pageSize: 50 }),
  ]);

  if (!productResult.ok) {
    if (productResult.kind === "not_found") {
      notFound();
    }
    return <ApiErrorState title="Não foi possível carregar este produto" />;
  }

  const tags = tagsResult.ok ? tagsResult.data.items : [];
  const justCreated = query.criado === "1";

  return (
    <ProductEditManager initialProduct={productResult.data} tags={tags} justCreated={justCreated} />
  );
}

export default function AdminEditProductPage({ params, searchParams }: AdminEditProductPageProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Link
          href="/admin"
          className="-ml-2 inline-flex min-h-11 w-fit items-center gap-1 rounded-lg px-2 text-sm font-semibold text-dea-blue outline-none focus-visible:ring-3 focus-visible:ring-dea-blue/50"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
          Voltar para produtos
        </Link>
        <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Editar produto</h1>
      </div>

      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <EditProductSection params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
