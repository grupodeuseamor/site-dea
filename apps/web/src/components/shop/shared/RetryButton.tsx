"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

interface RetryButtonProps {
  label?: string;
}

export function RetryButton({ label = "Tentar novamente" }: RetryButtonProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      onClick={() => startTransition(() => router.refresh())}
      disabled={pending}
    >
      <RefreshCw aria-hidden="true" className={pending ? "animate-spin" : undefined} />
      {pending ? "Tentando..." : label}
    </Button>
  );
}
