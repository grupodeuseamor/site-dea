import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16 text-center">
      <p
        aria-hidden="true"
        className="-rotate-3 font-display text-7xl font-black font-soft text-dea-heart"
      >
        404
      </p>
      <h1 className="font-display text-3xl font-black font-soft text-dea-blue">
        Página não encontrada
      </h1>
      <p className="font-hand text-2xl text-dea-blue">Mas até a ovelha perdida foi encontrada.</p>
      <p className="text-base text-dea-muted">Volta pra loja que a gente te ajuda.</p>
      <Button asChild size="lg">
        <Link href="/">Voltar à loja</Link>
      </Button>
    </main>
  );
}
