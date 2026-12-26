import { Suspense } from "react";
import { LoginPanel } from "./login-panel";

function LoginFallback() {
  return (
    <div
      role="status"
      className="paper-sheet w-full py-6 pr-5 pl-12 sm:py-8 sm:pr-8 text-base text-dea-muted"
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
