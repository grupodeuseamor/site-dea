"use client";

import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import { Polaroid } from "@/components/decor/Polaroid";
import { PriceSeal } from "@/components/decor/PriceSeal";
import { useAuth } from "@/components/providers/AuthProvider";
import { MAX_QUANTITY, useCart } from "@/components/providers/CartProvider";
import { QuantityStepper } from "@/components/shop/cart/QuantityStepper";
import { Button } from "@/components/ui/button";
import { buildLoginPageHref } from "@/lib/auth";
import { formatCentsToBRL, formatSizeLabel } from "@/lib/formatters";
import { useWishlist } from "@/lib/use-wishlist";
import { cn } from "@/lib/utils";
import type { Product } from "@/types/product";

interface ProductDetailsProps {
  product: Product;
}

/**
 * Página de Detalhes alinhada ao contrato da API:
 * - Oculta o seletor quando há apenas `UNICO`.
 * - Limita a quantidade ao `stockQuantity` do tamanho selecionado.
 * - Em tamanho esgotado, troca o carrinho pela lista de interesse (exige login).
 * - Alterna entre múltiplas imagens por setas na imagem principal ou miniaturas.
 */
export function ProductDetails({ product }: ProductDetailsProps) {
  const { addItem } = useCart();
  const sizeLabelId = useId();

  const isSingleUnico = product.sizes.length === 1 && product.sizes[0]?.size === "UNICO";
  const anyAvailable = product.sizes.some((size) => size.available);
  const initialSizeId = product.sizes.length === 1 ? product.sizes[0]?.id : undefined;

  const [selectedSizeId, setSelectedSizeId] = useState<string | undefined>(initialSizeId);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imageCount = product.images.length;
  const selectedSize = product.sizes.find((size) => size.id === selectedSizeId);
  const activeImage = product.images[activeImageIndex] ?? product.images[0];
  const coverImage = product.images[0];
  const showSizeSelector = !isSingleUnico && product.sizes.length > 0;
  // Sem tamanho escolhido, o produto todo esgotado já mostra a lista de interesse.
  const soldOut = selectedSize ? !selectedSize.available : !anyAvailable;
  const maxStock =
    selectedSize && !soldOut
      ? Math.max(1, Math.min(MAX_QUANTITY, selectedSize.stockQuantity))
      : MAX_QUANTITY;

  const { user, loading: loadingUser } = useAuth();
  const wishlist = useWishlist(user?.id);
  const interest = wishlist.items.find((item) => item.productSizeId === selectedSize?.id);
  const [saving, setSaving] = useState(false);

  function showPreviousImage() {
    setActiveImageIndex((current) => (current - 1 + imageCount) % imageCount);
  }

  function showNextImage() {
    setActiveImageIndex((current) => (current + 1) % imageCount);
  }

  function handleSelectSize(sizeId: string, stockQuantity: number) {
    setSelectedSizeId(sizeId);
    const saved = wishlist.items.find((item) => item.productSizeId === sizeId);
    setQuantity((current) => saved?.quantity ?? Math.max(1, Math.min(current, stockQuantity)));
    setError(null);
    setAdded(false);
  }

  async function handleInterest(action: () => Promise<string | null>) {
    setSaving(true);
    setError(null);
    setError(await action());
    setSaving(false);
  }

  function handleSaveInterest() {
    if (!selectedSize) {
      setError("Escolha um tamanho antes de marcar interesse.");
      return;
    }
    void handleInterest(() => wishlist.save(selectedSize.id, quantity));
  }

  function handleAdd() {
    if (!selectedSize) {
      setError("Escolha um tamanho antes de adicionar.");
      return;
    }

    addItem({
      productId: product.id,
      productSizeId: selectedSize.id,
      slug: product.slug,
      name: product.name,
      size: selectedSize.size,
      priceCents: product.priceCents,
      stockQuantity: selectedSize.stockQuantity,
      image: coverImage?.url ?? "",
      imageAlt: coverImage?.alt ?? product.name,
      quantity,
    });
    setError(null);
    setAdded(true);
  }

  return (
    <article className="grid gap-6 md:grid-cols-2 md:gap-8">
      <div className="flex flex-col gap-5 pt-3">
        <Polaroid className="-rotate-1">
          <div className="relative aspect-square overflow-hidden bg-dea-sand">
            {activeImage && (
              <Image
                src={activeImage.url}
                alt={activeImage.alt}
                fill
                unoptimized
                priority
                sizes="(min-width: 768px) 448px, 100vw"
                className="object-cover"
              />
            )}
            {imageCount > 1 && (
              <>
                <button
                  type="button"
                  onClick={showPreviousImage}
                  aria-label="Imagem anterior"
                  className="absolute top-1/2 left-2 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-dea-cream/90 text-dea-blue shadow-sm outline-none hover:bg-dea-cream focus-visible:ring-3 focus-visible:ring-dea-blue/50"
                >
                  <ChevronLeft aria-hidden="true" className="size-7" />
                </button>
                <button
                  type="button"
                  onClick={showNextImage}
                  aria-label="Próxima imagem"
                  className="absolute top-1/2 right-2 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-dea-cream/90 text-dea-blue shadow-sm outline-none hover:bg-dea-cream focus-visible:ring-3 focus-visible:ring-dea-blue/50"
                >
                  <ChevronRight aria-hidden="true" className="size-7" />
                </button>
              </>
            )}
          </div>
        </Polaroid>

        {imageCount > 1 && (
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">Fotos do produto</legend>
            {product.images.map((image, index) => {
              const selected = index === activeImageIndex;
              return (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => setActiveImageIndex(index)}
                  aria-label={`Ver foto ${index + 1} de ${product.images.length}`}
                  aria-pressed={selected}
                  className={cn(
                    "relative size-16 cursor-pointer overflow-hidden rounded-sm border-4 bg-dea-sand outline-none transition-colors focus-visible:ring-3 focus-visible:ring-dea-blue/50",
                    selected ? "border-dea-blue" : "border-dea-cream hover:border-dea-blue/60",
                  )}
                >
                  <Image
                    src={image.url}
                    alt={image.alt}
                    fill
                    unoptimized
                    sizes="64px"
                    className="object-cover"
                  />
                </button>
              );
            })}
          </fieldset>
        )}
      </div>

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          {product.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {product.tags.map((tag) => (
                <Link
                  key={tag.id}
                  href={`/?tags=${encodeURIComponent(tag.slug)}#produtos`}
                  className="rounded-full border border-dea-blue/40 bg-dea-cream px-3 py-1 text-sm font-semibold text-dea-blue outline-none hover:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/50"
                >
                  {tag.name}
                </Link>
              ))}
            </div>
          )}
          <h1 className="font-display text-3xl font-black font-soft text-dea-blue sm:text-4xl">
            {product.name}
          </h1>
          <div className="flex items-center gap-3 py-1">
            <PriceSeal>{formatCentsToBRL(product.priceCents)}</PriceSeal>
            <p className="-rotate-3 font-hand text-xl text-dea-heart">retira na quinta!</p>
          </div>
          <p className="text-base text-dea-ink">{product.description}</p>
        </div>

        {showSizeSelector && (
          <div className="flex flex-col gap-2">
            <p id={sizeLabelId} className="text-sm font-semibold text-dea-muted">
              Tamanho
            </p>
            <div role="radiogroup" aria-labelledby={sizeLabelId} className="flex flex-wrap gap-2">
              {product.sizes.map((sizeOption) => {
                const selected = selectedSizeId === sizeOption.id;
                const label = formatSizeLabel(sizeOption.size);
                return (
                  // biome-ignore lint/a11y/useSemanticElements: botões com role radio para um seletor visual de tamanhos
                  <button
                    key={sizeOption.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    // Esgotado continua selecionável, para a lista de interesse.
                    disabled={!sizeOption.available && sizeOption.stockQuantity > 0}
                    onClick={() => handleSelectSize(sizeOption.id, sizeOption.stockQuantity)}
                    className={cn(
                      "min-h-11 min-w-11 cursor-pointer rounded-full border px-4 font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-dea-blue/50",
                      selected
                        ? "border-dea-blue bg-dea-blue text-dea-cream"
                        : "border-dea-blue/40 bg-dea-cream text-dea-blue hover:border-dea-blue",
                      !sizeOption.available && "line-through",
                      !sizeOption.available && !selected && "text-dea-muted",
                    )}
                  >
                    {label}
                    {!sizeOption.available && <span className="sr-only"> (esgotado)</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-dea-muted">Quantidade</p>
          <div className="flex flex-wrap items-center gap-3">
            <QuantityStepper
              value={quantity}
              max={maxStock}
              disabled={!selectedSize}
              label="Quantidade"
              onChange={(value) => {
                setQuantity(value);
                setAdded(false);
              }}
            />
            {selectedSize && !soldOut && (
              <span className="text-sm text-dea-muted">
                {selectedSize.stockQuantity === 1
                  ? "Resta 1 unidade"
                  : `${selectedSize.stockQuantity} disponíveis`}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {soldOut ? (
            <>
              <p className="text-sm text-dea-ink">
                Esgotado. Marque seu interesse para entrar na conta do próximo pedido ao fornecedor.
                Não é reserva nem compra.
              </p>
              {!loadingUser && !user ? (
                <Button asChild size="lg" className="w-full text-base">
                  <Link href={buildLoginPageHref(`/produtos/${product.slug}`)}>
                    Entrar para marcar interesse
                  </Link>
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="w-full text-base"
                  onClick={handleSaveInterest}
                  disabled={loadingUser || saving}
                >
                  {interest ? "Atualizar quantidade" : "Tenho interesse"}
                </Button>
              )}
              {interest && (
                <Button
                  variant="outline"
                  onClick={() => void handleInterest(() => wishlist.remove(interest.productSizeId))}
                  disabled={saving}
                >
                  Remover interesse
                </Button>
              )}
            </>
          ) : (
            <Button size="lg" className="w-full text-base" onClick={handleAdd}>
              Adicionar ao carrinho
            </Button>
          )}
          <p role="status" aria-live="polite" className="min-h-6 text-sm">
            {error && <span className="text-dea-heart">{error}</span>}
            {!error && soldOut && interest && (
              <span className="inline-flex flex-wrap items-center gap-1 text-dea-good">
                <Check className="size-4" aria-hidden="true" /> Interesse marcado:{" "}
                {interest.quantity} un.{" "}
                <Link
                  href="/perfil?aba=interesses"
                  className="font-semibold text-dea-blue underline underline-offset-4"
                >
                  Ver meus interesses
                </Link>
              </span>
            )}
            {added && !soldOut && (
              <span className="inline-flex items-center gap-1 text-dea-good">
                <Check className="size-4" aria-hidden="true" /> Adicionado!{" "}
                <Link
                  href="/carrinho"
                  className="font-semibold text-dea-blue underline underline-offset-4"
                >
                  Ver carrinho
                </Link>
              </span>
            )}
          </p>
        </div>
      </div>
    </article>
  );
}
