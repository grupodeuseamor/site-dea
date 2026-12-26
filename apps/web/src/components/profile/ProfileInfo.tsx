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
    <div className="flex flex-col gap-1">
      <dt className="text-sm font-semibold text-dea-blue">{label}</dt>
      <dd className="text-base text-dea-ink">{children}</dd>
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
      className="rounded-xl border border-dea-line bg-dea-cream p-5 shadow-sm sm:p-6"
    >
      <h2
        id="perfil-informacoes-titulo"
        className="font-display text-xl font-black font-soft text-dea-blue"
      >
        Informações pessoais
      </h2>

      <dl className="mt-5 grid gap-5 sm:grid-cols-2">
        <InfoItem label="Nome">{user.name}</InfoItem>

        <InfoItem label="Telefone">
          {user.phone ? formatPhone(user.phone) : "Não informado"}
        </InfoItem>
      </dl>

      <div className="mt-6">
        <h3 className="text-sm font-semibold text-dea-blue">Endereço</h3>
        {user.address ? (
          <address className="mt-2 text-base text-dea-ink not-italic">
            {formatAddress(user.address)}
          </address>
        ) : (
          <p className="mt-2 text-base text-dea-ink">Não informado</p>
        )}
      </div>
    </section>
  );
}
