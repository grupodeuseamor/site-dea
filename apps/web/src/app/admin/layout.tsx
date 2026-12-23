import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { SITE_NAME } from "@/config/site";

export const metadata: Metadata = {
  title: `Admin · ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-3 pt-6 pb-14 sm:px-6 sm:pt-8">
      <Suspense fallback={<div className="h-14 border-b border-dea-line" />}>
        <AdminNav />
      </Suspense>
      {children}
    </main>
  );
}
