import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ProductCreateForm } from "@/components/admin/ProductCreateForm";
import { ApiErrorState } from "@/components/shop/shared/ApiErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { listAdminTags } from "@/lib/api/admin";

async function CreateFormSection() {
  const tagsResult = await listAdminTags({ pageSize: 50 });
  if (!tagsResult.ok) {
    return <ApiErrorState title="Não foi possível carregar as tags para o cadastro" />;
  }
  return <ProductCreateForm tags={tagsResult.data.items} />;
}

export const instant = false;

export default function AdminNewProductPage() {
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
        <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Novo produto</h1>
      </div>

      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <CreateFormSection />
      </Suspense>
    </div>
  );
}
