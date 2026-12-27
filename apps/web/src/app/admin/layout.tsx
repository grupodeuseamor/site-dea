import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { SITE_NAME } from "@/config/site";
import { requireAdmin } from "@/lib/api/session";

export const metadata: Metadata = {
  title: `Admin · ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

// A sessão é lida antes de renderizar qualquer conteúdo admin: a rota pode bloquear.
export const instant = false;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-3 pt-6 pb-14 sm:px-6 sm:pt-8">
      <Suspense fallback={<div className="h-20 border-b-2 border-dea-blue" />}>
        <AdminNav />
      </Suspense>
      {children}
    </main>
  );
}
