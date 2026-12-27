import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AuthUser, UserAddress } from "@/lib/auth";
import { formatPhone, formatPostalCode } from "@/lib/br-format";

function formatAddress(address: UserAddress): string {
  const complement = address.complement ? `, ${address.complement}` : "";
  return `${address.street}, ${address.number}${complement}, ${address.neighborhood}, ${address.city} - ${address.state}, CEP ${formatPostalCode(address.postalCode)}`;
}

interface InfoItemProps {
  label: string;
  children: React.ReactNode;
}

function InfoItem({ label, children }: InfoItemProps) {
  return (
    <div>
      <dt className="text-sm leading-8 font-semibold text-dea-blue">{label}</dt>
      <dd className="text-base leading-8 text-dea-ink">{children}</dd>
    </div>
  );
}

interface ProfileInfoProps {
  user: AuthUser;
  onEdit: () => void;
}

export function ProfileInfo({ user, onEdit }: ProfileInfoProps) {
  return (
    <section
      aria-labelledby="perfil-informacoes-titulo"
      className="bg-caderno-ruled py-8 pr-4 pl-8 shadow-paper sm:pr-6 sm:pl-16"
    >
      {/* Tudo em múltiplos da pauta (32px); o deslocamento apoia o texto sobre o traço. */}
      <div className="relative top-1.5">
        {/* A linha tem a altura de uma pauta; o botão de 44px sobra por cima e por baixo. */}
        <div className="flex h-8 items-center justify-between gap-2">
          <h2
            id="perfil-informacoes-titulo"
            className="font-display text-lg leading-8 font-black font-soft text-dea-blue sm:text-xl"
          >
            Informações pessoais
          </h2>
          <Button
            type="button"
            variant="outline"
            className="-my-1.5 min-w-11 shrink-0 bg-dea-cream"
            onClick={onEdit}
          >
            <Pencil aria-hidden="true" />
            {/* No celular fica só o ícone, para o título caber em uma linha. */}
            <span className="sr-only sm:not-sr-only">Editar</span>
          </Button>
        </div>

        <dl className="mt-8 grid gap-x-5 gap-y-8 sm:grid-cols-2">
          <InfoItem label="Nome">{user.name}</InfoItem>

          <InfoItem label="Telefone">
            {user.phone ? formatPhone(user.phone) : "Não informado"}
          </InfoItem>
        </dl>

        <div className="mt-8">
          <h3 className="text-sm leading-8 font-semibold text-dea-blue">Endereço</h3>
          {user.address ? (
            <address className="text-base leading-8 text-dea-ink not-italic">
              {formatAddress(user.address)}
            </address>
          ) : (
            <p className="text-base leading-8 text-dea-ink">Não informado</p>
          )}
        </div>
      </div>
    </section>
  );
}
