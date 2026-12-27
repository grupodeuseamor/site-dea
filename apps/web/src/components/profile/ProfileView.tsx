"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { LinkedProviders } from "@/components/profile/LinkedProviders";
import { LogoutButton } from "@/components/profile/LogoutButton";
import { MyInterests } from "@/components/profile/MyInterests";
import { MyOrders } from "@/components/profile/MyOrders";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { ProfileInfo } from "@/components/profile/ProfileInfo";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  // A aba fica na URL (`?aba=pedidos`), para os links e o recarregar.
  const aba = useSearchParams().get("aba");
  const tab = aba === "pedidos" || aba === "interesses" ? aba : "dados";

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (!user) {
    return (
      <section
        aria-labelledby="perfil-deslogado-titulo"
        className="paper-sheet py-6 pr-5 pl-12 sm:py-8 sm:pr-8"
      >
        <h1
          id="perfil-deslogado-titulo"
          className="font-display text-3xl font-black font-soft text-dea-blue"
        >
          Meu perfil
        </h1>
        <p className="mt-2 text-base text-dea-muted">
          Entre na sua conta para ver e editar seus dados.
        </p>
        <Button asChild size="lg" className="mt-6">
          <Link href={buildLoginPageHref("/perfil")}>Entrar</Link>
        </Button>
      </section>
    );
  }

  function handleTabChange(value: string) {
    window.history.replaceState(null, "", value === "dados" ? "/perfil" : `?aba=${value}`);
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
      <div className="flex items-center gap-3">
        <UserAvatar user={user} className="size-12 text-lg" />
        <h1 className="font-display text-3xl font-black font-soft text-dea-blue">Meu perfil</h1>
      </div>

      {editing ? (
        <ProfileForm key={user.id} user={user} onCancel={handleCancel} onSaved={handleSaved} />
      ) : (
        <Tabs value={tab} onValueChange={handleTabChange}>
          <TabsList aria-label="Seções do perfil">
            <TabsTrigger value="dados">Meus dados</TabsTrigger>
            <TabsTrigger value="pedidos">Meus pedidos</TabsTrigger>
            <TabsTrigger value="interesses">Interesses</TabsTrigger>
          </TabsList>
          <TabsContent value="dados">
            <ProfileInfo user={user} onEdit={handleEdit} />
            <LinkedProviders providers={user.providers} />
            <LogoutButton />
          </TabsContent>
          <TabsContent value="pedidos">
            <MyOrders />
          </TabsContent>
          <TabsContent value="interesses">
            <MyInterests userId={user.id} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
