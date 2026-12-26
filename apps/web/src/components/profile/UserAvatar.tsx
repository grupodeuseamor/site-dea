"use client";

import Image from "next/image";
import { useState } from "react";
import type { AuthUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

interface UserAvatarProps {
  user: AuthUser;
  className?: string;
}

export function UserAvatar({ user, className }: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showAvatar = Boolean(user.avatarUrl) && failedUrl !== user.avatarUrl;

  if (user.avatarUrl && showAvatar) {
    return (
      <Image
        src={user.avatarUrl}
        alt=""
        width={64}
        height={64}
        className={cn("shrink-0 rounded-full border border-dea-line object-cover", className)}
        onError={() => setFailedUrl(user.avatarUrl)}
      />
    );
  }

  const initial = user.name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-dea-blue font-bold text-dea-cream",
        className,
      )}
    >
      {initial}
    </span>
  );
}
