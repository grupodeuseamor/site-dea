import { Suspense } from "react";
import { StoreSettingsForm } from "@/components/admin/StoreSettingsForm";
import { ApiErrorState } from "@/components/shop/shared/ApiErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { getAdminStoreSettings, listAdminProducts } from "@/lib/api/admin";

async function StoreSettingsSection() {
  const [settingsResult, productsResult] = await Promise.all([
    getAdminStoreSettings(),
    listAdminProducts({ pageSize: 50, active: true, sortBy: "name", sortDir: "asc" }),
  ]);

  if (!settingsResult.ok || !productsResult.ok) {
    return <ApiErrorState title="Não foi possível carregar as configurações de destaque" />;
  }

  return (
    <StoreSettingsForm initialSettings={settingsResult.data} products={productsResult.data.items} />
  );
}

export const instant = false;

export default function AdminHighlightPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Destaque da home</h1>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <StoreSettingsSection />
      </Suspense>
    </div>
  );
}
