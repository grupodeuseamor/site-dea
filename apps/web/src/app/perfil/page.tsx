import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileView } from "@/components/profile/ProfileView";
import { SITE_NAME } from "@/config/site";

export const metadata: Metadata = {
  title: `Meu perfil · ${SITE_NAME}`,
};

function ProfileFallback() {
  return (
    <div
      role="status"
      className="rounded-xl border border-dea-line bg-dea-cream p-6 text-sm text-dea-muted shadow-sm sm:p-8"
    >
      Carregando…
    </div>
  );
}

export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:py-12">
      <Suspense fallback={<ProfileFallback />}>
        <ProfileView />
      </Suspense>
    </main>
  );
}
