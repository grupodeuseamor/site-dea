import { Suspense } from "react";
import { WishlistDemandList } from "@/components/admin/WishlistDemandList";
import { ApiErrorState } from "@/components/shop/shared/ApiErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { getAdminWishlistDemand } from "@/lib/api/admin";

async function DemandSection() {
  const result = await getAdminWishlistDemand();
  if (!result.ok) {
    return <ApiErrorState title="Não foi possível carregar os interesses" />;
  }
  return <WishlistDemandList products={result.data.products} />;
}

export const instant = false;

export default function AdminWishlistPage() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Interesses</h1>
        <p className="text-sm text-dea-muted">
          Tamanhos esgotados que as pessoas pediram, do mais procurado ao menos.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <DemandSection />
      </Suspense>
    </div>
  );
}
