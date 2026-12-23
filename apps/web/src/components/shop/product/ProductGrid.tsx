import { ProductCard } from "@/components/shop/product/ProductCard";
import type { Product } from "@/types/product";

interface ProductGridProps {
  products: Product[];
  hasActiveFilters?: boolean;
}

/** Grade responsiva com os produtos ativos retornados pela API. */
export function ProductGrid({ products, hasActiveFilters = false }: ProductGridProps) {
  if (products.length === 0) {
    return (
      <p className="font-hand text-lg text-dea-muted">
        {hasActiveFilters
          ? "Nenhum produto encontrado para esses filtros."
          : "Nenhum produto disponível por enquanto."}
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      {products.map((product) => (
        <li key={product.id} className="min-w-0">
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
