import { ProviderIcon } from "@/components/icons/ProviderIcon";
import { type LinkedProvider, PROVIDER_LABELS } from "@/lib/auth";

interface LinkedProvidersProps {
  providers: LinkedProvider[];
}

export function LinkedProviders({ providers }: LinkedProvidersProps) {
  return (
    <section
      aria-labelledby="provedores-titulo"
      className="bg-caderno-ruled py-8 pr-4 pl-8 shadow-paper sm:pr-6 sm:pl-16"
    >
      <div className="relative top-1.5">
        <h2
          id="provedores-titulo"
          className="font-display text-xl leading-8 font-black font-soft text-dea-blue"
        >
          Provedores vinculados
        </h2>

        {providers.length === 0 ? (
          <p className="mt-8 text-sm leading-8 text-dea-muted">Nenhum provedor vinculado.</p>
        ) : (
          <ul className="mt-8 flex flex-col gap-8">
            {providers.map((provider) => (
              <li
                key={`${provider.provider}-${provider.email}`}
                className="flex h-16 items-center gap-3"
              >
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-full border border-dea-line bg-dea-cream text-dea-blue"
                >
                  <ProviderIcon provider={provider.provider} className="size-5" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm leading-8 font-semibold text-dea-blue">
                    {PROVIDER_LABELS[provider.provider]}
                  </span>
                  <span className="truncate text-sm leading-8 text-dea-ink">{provider.email}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
