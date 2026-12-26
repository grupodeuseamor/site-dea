"use client";

import { Pencil } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LinkedProviders } from "@/components/profile/LinkedProviders";
import { LogoutButton } from "@/components/profile/LogoutButton";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { ProfileInfo } from "@/components/profile/ProfileInfo";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { buildLoginPageHref } from "@/lib/auth";

function ProfileSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Carregando perfil…</span>
      <div aria-hidden="true" className="h-16 animate-pulse rounded-xl bg-dea-sand/70" />
      <div aria-hidden="true" className="h-64 animate-pulse rounded-xl bg-dea-sand/70" />
      <div aria-hidden="true" className="h-32 animate-pulse rounded-xl bg-dea-sand/70" />
    </div>
  );
}

export function ProfileView() {
  const { user, loading } = useAuth();
  const [editing, setEditing] = useState(false);

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (!user) {
    return (
      <section
        aria-labelledby="perfil-deslogado-titulo"
        className="rounded-xl border border-dea-line bg-dea-cream p-6 shadow-sm sm:p-8"
      >
        <h1
          id="perfil-deslogado-titulo"
          className="font-display text-3xl font-black font-soft text-dea-blue"
        >
          Meu perfil
        </h1>
        <p className="mt-2 text-sm text-dea-muted sm:text-base">
          Entre na sua conta para ver e editar seus dados.
        </p>
        <Button asChild size="lg" className="mt-6">
          <Link href={buildLoginPageHref("/perfil")}>Entrar</Link>
        </Button>
      </section>
    );
  }

  function handleEdit() {
    setEditing(true);
  }

  function handleCancel() {
    setEditing(false);
  }

  function handleSaved() {
    setEditing(false);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <UserAvatar user={user} className="size-12 text-lg" />
          <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Meu perfil</h1>
        </div>
        {!editing && (
          <Button type="button" variant="outline" size="lg" onClick={handleEdit}>
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        )}
      </div>

      {editing ? (
        <ProfileForm key={user.id} user={user} onCancel={handleCancel} onSaved={handleSaved} />
      ) : (
        <>
          <ProfileInfo user={user} />
          <LinkedProviders providers={user.providers} />
          <LogoutButton />
        </>
      )}
    </div>
  );
}
