import { Suspense } from "react";
import { TagsManager } from "@/components/admin/TagsManager";
import { ApiErrorState } from "@/components/shop/shared/ApiErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { listAdminTags } from "@/lib/api/admin";

async function TagsSection() {
  const result = await listAdminTags({ pageSize: 50, includeDeleted: true });
  if (!result.ok) {
    return <ApiErrorState title="Não foi possível carregar as tags" />;
  }
  return <TagsManager initialTags={result.data.items} />;
}

export const instant = false;

export default function AdminTagsPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Tags</h1>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <TagsSection />
      </Suspense>
    </div>
  );
}
