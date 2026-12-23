"use client";

import { Check, Loader2, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  deleteProductAction,
  discardUploadedImagesAction,
  saveProductAction,
} from "@/app/admin/actions";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { type DraftSize, SizeMatrixEditor } from "@/components/admin/SizeMatrixEditor";
import { Button } from "@/components/ui/button";
import { type DraftImage, MAX_PRODUCT_IMAGES, revokeDraftPreview } from "@/lib/admin/image-drafts";
import { uploadDraftImages } from "@/lib/admin/uploads";
import { centsToBRLInput, parseBRLToCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type {
  AdminProduct,
  AdminProductImage,
  AdminProductSize,
  AdminTag,
  SaveProductImagePayload,
} from "@/types/product";

interface ProductEditManagerProps {
  initialProduct: AdminProduct;
  tags: AdminTag[];
  justCreated?: boolean;
}

function toDraftSizes(sizes: AdminProductSize[]): DraftSize[] {
  return sizes
    .filter((item) => item.deletedAt === null)
    .map((item) => ({
      size: item.size,
      stockQuantity: item.stockQuantity,
      active: item.active,
    }));
}

function toDraftImages(images: AdminProductImage[]): DraftImage[] {
  return images.map((image) => ({
    localId: image.id,
    source: "existing",
    url: image.url,
    alt: image.alt,
  }));
}

export function ProductEditManager({
  initialProduct,
  tags,
  justCreated = false,
}: ProductEditManagerProps) {
  const router = useRouter();

  const [product, setProduct] = useState(initialProduct);
  const [name, setName] = useState(initialProduct.name);
  const [slug, setSlug] = useState(initialProduct.slug);
  const [priceInput, setPriceInput] = useState(centsToBRLInput(initialProduct.priceCents));
  const [description, setDescription] = useState(initialProduct.description);
  const [internalNote, setInternalNote] = useState(initialProduct.internalNote ?? "");
  const [active, setActive] = useState(initialProduct.active);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(
    initialProduct.tags.filter((tag) => tag.deletedAt === null).map((tag) => tag.id),
  );
  const [sizes, setSizes] = useState<DraftSize[]>(() => toDraftSizes(initialProduct.sizes));
  const [images, setImages] = useState<DraftImage[]>(() => toDraftImages(initialProduct.images));

  const [saving, setSaving] = useState(false);
  const [savingStage, setSavingStage] = useState<string | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(
    justCreated ? "Produto cadastrado com sucesso!" : null,
  );
  const [error, setError] = useState<string | null>(null);

  const selectableTags = tags.filter((tag) => tag.deletedAt === null);
  const isDeleted = product.deletedAt !== null;
  const disabled = saving || isDeleted;

  function toggleTag(tagId: string) {
    setSelectedTagIds((current) =>
      current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId],
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);

    const priceCents = parseBRLToCents(priceInput);
    if (priceCents === null) {
      setError("Informe um preço válido (ex.: 65,00).");
      return;
    }

    if (sizes.length === 0) {
      setError("Adicione ao menos um tamanho.");
      return;
    }

    if (images.length > MAX_PRODUCT_IMAGES) {
      setError(
        `Um produto pode ter no máximo ${MAX_PRODUCT_IMAGES} imagens. Remova ${images.length - MAX_PRODUCT_IMAGES} imagem(ns) antes de salvar.`,
      );
      return;
    }

    const missingAlt = images.find((image) => image.alt.trim().length < 2);
    if (missingAlt) {
      setError("Preencha o texto alternativo (mín. 2 caracteres) de todas as imagens.");
      return;
    }

    setSaving(true);
    setSavingStage("Enviando imagens...");
    const upload = await uploadDraftImages(images, "products", (current, total) => {
      setSavingStage(`Enviando imagem ${current} de ${total}...`);
    });

    if (!upload.ok) {
      if (upload.uploadedUrls.length > 0) {
        await discardUploadedImagesAction(upload.uploadedUrls);
      }
      setSaving(false);
      setSavingStage(null);
      setError(upload.message);
      return;
    }

    const payloadImages: SaveProductImagePayload[] = [];
    for (const image of images) {
      const alt = image.alt.trim();
      if (image.source === "existing") {
        payloadImages.push({ kind: "existing", id: image.localId, alt });
      } else {
        const url = upload.urls.get(image.localId);
        if (!url) {
          const uploadedUrls = [...upload.urls.values()];
          if (uploadedUrls.length > 0) {
            await discardUploadedImagesAction(uploadedUrls);
          }
          setSaving(false);
          setSavingStage(null);
          setError("Não foi possível preparar as imagens. Tente novamente.");
          return;
        }
        payloadImages.push({ kind: "new", url, alt });
      }
    }

    setSavingStage("Salvando...");
    const trimmedSlug = slug.trim();
    const result = await saveProductAction(product.id, {
      name: name.trim(),
      ...(trimmedSlug ? { slug: trimmedSlug } : {}),
      description: description.trim(),
      priceCents,
      active,
      internalNote: internalNote.trim() ? internalNote.trim() : null,
      sizes,
      images: payloadImages,
      tagIds: selectedTagIds,
    });

    if (!result.ok) {
      const uploadedUrls = [...upload.urls.values()];
      if (uploadedUrls.length > 0) {
        await discardUploadedImagesAction(uploadedUrls);
      }
      setSaving(false);
      setSavingStage(null);
      setError(result.message);
      return;
    }

    for (const image of images) {
      if (image.source === "file") {
        revokeDraftPreview(image);
      }
    }

    const updated = result.data;
    setProduct(updated);
    setSlug(updated.slug);
    setSizes(toDraftSizes(updated.sizes));
    setImages(toDraftImages(updated.images));
    setSelectedTagIds(updated.tags.filter((tag) => tag.deletedAt === null).map((tag) => tag.id));
    setSaving(false);
    setSavingStage(null);
    setFeedback("Alterações salvas!");
    router.refresh();
  }

  async function handleDeleteProduct() {
    const confirmed = window.confirm(
      `Remover "${product.name}" da vitrine? O histórico será preservado (soft delete).`,
    );
    if (!confirmed) return;

    setDeletingProduct(true);
    setError(null);
    const result = await deleteProductAction(product.id);
    setDeletingProduct(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    router.push("/admin");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      {isDeleted && (
        <p className="rounded-lg border border-dea-heart/30 bg-dea-heart/10 p-3 text-sm font-semibold text-dea-heart">
          Este produto está removido (soft delete) e não aparece na vitrine.
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-6 rounded-xl border border-dea-line bg-dea-cream p-4 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-black font-soft text-dea-blue">
            Dados do produto
          </h2>
          {!isDeleted && product.active && (
            <Link
              href={`/produtos/${product.slug}`}
              className="text-sm font-semibold text-dea-blue underline"
            >
              Ver na vitrine
            </Link>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
            Nome *
            <input
              type="text"
              required
              minLength={2}
              maxLength={160}
              disabled={disabled}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
            Slug (URL)
            <input
              type="text"
              maxLength={120}
              disabled={disabled}
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
            Preço (R$) *
            <input
              type="text"
              required
              inputMode="decimal"
              disabled={disabled}
              value={priceInput}
              onChange={(event) => setPriceInput(event.target.value)}
              className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 font-normal tabular-nums outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
            />
          </label>

          <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 self-end text-sm font-semibold text-dea-ink">
            <input
              type="checkbox"
              disabled={disabled}
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
              className="size-4 accent-dea-blue"
            />
            Produto ativo na vitrine
          </label>
        </div>

        <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
          Descrição *
          <textarea
            required
            minLength={2}
            maxLength={4000}
            rows={4}
            disabled={disabled}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="rounded-lg border border-dea-line bg-dea-paper p-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
          Nota interna
          <textarea
            maxLength={4000}
            rows={2}
            disabled={disabled}
            value={internalNote}
            onChange={(event) => setInternalNote(event.target.value)}
            className="rounded-lg border border-dea-line bg-dea-paper p-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
          />
        </label>

        {!isDeleted && selectableTags.length > 0 && (
          <fieldset className="flex flex-col gap-2" disabled={disabled}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-semibold text-dea-ink">Tags</legend>
              <Link href="/admin/tags" className="text-xs font-semibold text-dea-blue underline">
                Gerenciar tags
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectableTags.map((tag) => {
                const selected = selectedTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleTag(tag.id)}
                    className={cn(
                      "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-dea-blue/50",
                      selected
                        ? "border-dea-blue bg-dea-blue text-dea-cream"
                        : "border-dea-line bg-dea-paper text-dea-blue hover:border-dea-blue",
                    )}
                  >
                    {selected && <Check className="size-4" aria-hidden="true" />}
                    {tag.name}
                    {!tag.active && <span className="text-xs opacity-75">(inativa)</span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {!isDeleted && (
          <section className="border-t border-dea-line pt-5">
            <SizeMatrixEditor sizes={sizes} onChange={setSizes} />
          </section>
        )}

        {!isDeleted && (
          <section className="border-t border-dea-line pt-5">
            <ImageUploader
              images={images}
              onChange={setImages}
              multiple
              maxImages={MAX_PRODUCT_IMAGES}
              disabled={saving}
            />
          </section>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-dea-heart/30 bg-dea-heart/5 p-3 text-sm font-semibold text-dea-heart"
          >
            {error}
          </p>
        )}
        {feedback && (
          <p
            role="status"
            className="inline-flex items-center gap-1 text-sm font-semibold text-dea-good"
          >
            <Check className="size-4" aria-hidden="true" /> {feedback}
          </p>
        )}

        {!isDeleted && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dea-line pt-5">
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteProduct}
              disabled={saving || deletingProduct}
            >
              <Trash2 aria-hidden="true" />
              {deletingProduct ? "Removendo..." : "Remover produto"}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Save aria-hidden="true" />
              )}
              {saving ? (savingStage ?? "Salvando...") : "Salvar alterações"}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
