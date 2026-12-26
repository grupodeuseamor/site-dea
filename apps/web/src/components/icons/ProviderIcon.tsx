import { KeyRound } from "lucide-react";
import Image from "next/image";
import type { AuthProviderId } from "@/lib/auth";

const PROVIDER_ICON_SRC: Partial<Record<AuthProviderId, string>> = {
  GOOGLE: "/icons/google.svg",
};

interface ProviderIconProps {
  provider: AuthProviderId;
  className?: string;
}

export function ProviderIcon({ provider, className = "size-5" }: ProviderIconProps) {
  const src = PROVIDER_ICON_SRC[provider];
  if (!src) {
    return <KeyRound className={className} aria-hidden="true" />;
  }

  return (
    <Image
      src={src}
      alt=""
      width={24}
      height={24}
      unoptimized
      aria-hidden="true"
      className={className}
    />
  );
}
