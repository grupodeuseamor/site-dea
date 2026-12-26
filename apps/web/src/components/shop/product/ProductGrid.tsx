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
      <p className="paper-sheet py-8 pr-4 pl-12 font-hand text-2xl text-dea-blue">
        {hasActiveFilters
          ? "Nenhum produto encontrado para esses filtros."
          : "Nenhum produto disponível por enquanto."}
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-4 pt-2 sm:grid-cols-3 sm:gap-5">
      {products.map((product) => (
        <li key={product.id} className="group/item min-w-0">
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
