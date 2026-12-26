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
}

export function ProfileInfo({ user }: ProfileInfoProps) {
  return (
    <section
      aria-labelledby="perfil-informacoes-titulo"
      className="bg-caderno-ruled py-8 pr-4 pl-8 shadow-paper sm:pr-6 sm:pl-16"
    >
      {/* Tudo em múltiplos da pauta (32px); o deslocamento apoia o texto sobre o traço. */}
      <div className="relative top-1.5">
        <h2
          id="perfil-informacoes-titulo"
          className="font-display text-xl leading-8 font-black font-soft text-dea-blue"
        >
          Informações pessoais
        </h2>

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
