import Image from "next/image";
import Link from "next/link";
import { formatPhone } from "@/lib/br-format";
import { formatSizeLabel } from "@/lib/formatters";
import { formatDateTime } from "@/lib/orders";
import type { WishlistDemandProduct } from "@/types/wishlist";

const units = (quantity: number) => (quantity === 1 ? "1 unidade" : `${quantity} unidades`);
const people = (total: number) => (total === 1 ? "1 pessoa" : `${total} pessoas`);

function DemandCard({ product }: { product: WishlistDemandProduct }) {
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-dea-sand bg-dea-cream p-4">
      <div className="flex items-center gap-3">
        <div className="relative size-16 shrink-0 overflow-hidden rounded-sm bg-dea-sand">
          {product.image && (
            <Image
              src={product.image}
              alt={product.imageAlt}
              fill
              unoptimized
              sizes="64px"
              className="object-cover"
            />
          )}
        </div>
        <div className="min-w-0">
          <h2 className="font-semibold text-dea-ink">
            <Link
              href={`/admin/produtos/${product.productId}`}
              className="outline-none hover:underline focus-visible:underline"
            >
              {product.name}
            </Link>
          </h2>
          <p className="text-sm text-dea-muted">
            {units(product.totalQuantity)} · {people(product.totalPeople)}
            {!product.active && " · produto oculto na loja"}
          </p>
        </div>
      </div>

      <ul className="flex flex-col gap-2">
        {product.sizes.map((size) => (
          <li key={size.productSizeId}>
            <details className="rounded-lg border border-dea-line bg-dea-paper">
              <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 rounded-lg px-3 py-2 outline-none focus-visible:ring-3 focus-visible:ring-dea-blue/50">
                <span className="font-semibold text-dea-blue">{formatSizeLabel(size.size)}</span>
                <span className="text-sm text-dea-ink">
                  {units(size.quantity)} · {people(size.people.length)}
                </span>
              </summary>
              <ul className="flex flex-col divide-y divide-dea-line px-3">
                {size.people.map((person) => (
                  <li key={person.userId} className="flex flex-col py-2 text-sm text-dea-text">
                    <span className="font-semibold">
                      {person.name} · {person.quantity} un.
                    </span>
                    <span>{person.phone ? formatPhone(person.phone) : "Sem telefone"}</span>
                    {person.emails.map((email) => (
                      <a
                        key={email}
                        href={`mailto:${email}`}
                        className="break-all text-dea-blue underline underline-offset-4"
                      >
                        {email}
                      </a>
                    ))}
                    <span className="text-dea-muted">Desde {formatDateTime(person.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </li>
  );
}

export function WishlistDemandList({ products }: { products: WishlistDemandProduct[] }) {
  if (products.length === 0) {
    return (
      <p className="text-base text-dea-muted">
        Ninguém marcou interesse em um tamanho esgotado ainda.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {products.map((product) => (
        <DemandCard key={product.productId} product={product} />
      ))}
    </ul>
  );
}
