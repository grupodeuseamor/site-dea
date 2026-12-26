import { Suspense } from "react";
import { LoginPanel } from "./login-panel";

function LoginFallback() {
  return (
    <div
      role="status"
      className="w-full rounded-xl border border-dea-line bg-dea-cream p-6 text-sm text-dea-muted shadow-sm sm:p-8"
    >
      Carregando…
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
      <Suspense fallback={<LoginFallback />}>
        <LoginPanel />
      </Suspense>
    </main>
  );
}
