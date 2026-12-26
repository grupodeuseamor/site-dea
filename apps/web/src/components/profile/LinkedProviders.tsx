import { ProviderIcon } from "@/components/icons/ProviderIcon";
import { type LinkedProvider, PROVIDER_LABELS } from "@/lib/auth";

interface LinkedProvidersProps {
  providers: LinkedProvider[];
}

export function LinkedProviders({ providers }: LinkedProvidersProps) {
  return (
    <section
      aria-labelledby="provedores-titulo"
      className="rounded-xl border border-dea-line bg-dea-cream p-5 shadow-sm sm:p-6"
    >
      <h2
        id="provedores-titulo"
        className="font-display text-xl font-black font-soft text-dea-blue"
      >
        Provedores vinculados
      </h2>

      {providers.length === 0 ? (
        <p className="mt-4 text-sm text-dea-muted">Nenhum provedor vinculado.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {providers.map((provider) => (
            <li
              key={`${provider.provider}-${provider.email}`}
              className="flex items-center gap-3 rounded-lg border border-dea-line bg-dea-paper p-3"
            >
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-full border border-dea-line bg-dea-cream text-dea-blue"
              >
                <ProviderIcon provider={provider.provider} className="size-5" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-semibold text-dea-blue">
                  {PROVIDER_LABELS[provider.provider]}
                </span>
                <span className="truncate text-sm text-dea-ink">{provider.email}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
