"use client";

import { Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createProductAction, discardUploadedImagesAction } from "@/app/admin/actions";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { type DraftSize, SizeMatrixEditor } from "@/components/admin/SizeMatrixEditor";
import { Button } from "@/components/ui/button";
import type { DraftImage } from "@/lib/admin/image-drafts";
import { uploadDraftImages } from "@/lib/admin/uploads";
import { parseBRLToCents, slugify } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { AdminTag } from "@/types/product";

interface ProductCreateFormProps {
  tags: AdminTag[];
}

export function ProductCreateForm({ tags }: ProductCreateFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [priceInput, setPriceInput] = useState("");
  const [description, setDescription] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [active, setActive] = useState(true);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [sizes, setSizes] = useState<DraftSize[]>([
    { size: "UNICO", stockQuantity: 0, active: true },
  ]);
  const [images, setImages] = useState<DraftImage[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const selectableTags = tags.filter((tag) => tag.deletedAt === null);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugEdited) {
      setSlug(slugify(value));
    }
  }

  function toggleTag(tagId: string) {
    setSelectedTagIds((current) =>
      current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId],
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setErrors([]);

    const priceCents = parseBRLToCents(priceInput);
    if (priceCents === null) {
      setError("Informe um preço válido (ex.: 65,00).");
      return;
    }

    if (sizes.length === 0) {
      setError("Adicione ao menos um tamanho.");
      return;
    }

    const missingAlt = images.find((image) => image.alt.trim().length < 2);
    if (missingAlt) {
      setError("Preencha o texto alternativo (mín. 2 caracteres) de todas as imagens.");
      return;
    }

    setSubmitting(true);
    setSubmitStage("Enviando imagens...");
    const upload = await uploadDraftImages(images, "products", (current, total) => {
      setSubmitStage(`Enviando imagem ${current} de ${total}...`);
    });

    if (!upload.ok) {
      if (upload.uploadedUrls.length > 0) {
        await discardUploadedImagesAction(upload.uploadedUrls);
      }
      setSubmitting(false);
      setSubmitStage(null);
      setError(upload.message);
      return;
    }

    const payloadImages: Array<{ url: string; alt: string }> = [];
    for (const image of images) {
      const url = image.source === "existing" ? image.url : upload.urls.get(image.localId);
      if (!url) {
        if (upload.urls.size > 0) {
          await discardUploadedImagesAction([...upload.urls.values()]);
        }
        setSubmitting(false);
        setSubmitStage(null);
        setError("Não foi possível preparar as imagens. Tente novamente.");
        return;
      }
      payloadImages.push({ url, alt: image.alt.trim() });
    }

    setSubmitStage("Salvando produto...");
    const trimmedSlug = slug.trim();
    const result = await createProductAction({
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
      setError(result.message);
      setErrors(result.errors ?? []);
      setSubmitting(false);
      setSubmitStage(null);
      return;
    }

    router.push(`/admin/produtos/${result.data.id}?criado=1`);
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-6 rounded-xl border border-dea-line bg-dea-cream p-4 shadow-sm sm:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
          Nome do produto *
          <input
            type="text"
            required
            minLength={2}
            maxLength={160}
            value={name}
            onChange={(event) => handleNameChange(event.target.value)}
            placeholder="Ex.: Camiseta Sagrado Coração"
            className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
          Endereço na URL
          <input
            type="text"
            maxLength={120}
            value={slug}
            onChange={(event) => {
              setSlugEdited(true);
              setSlug(event.target.value);
            }}
            placeholder="camiseta-sagrado-coracao"
            className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
          Preço (R$) *
          <input
            type="text"
            required
            inputMode="decimal"
            value={priceInput}
            onChange={(event) => setPriceInput(event.target.value)}
            placeholder="65,00"
            className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 font-normal tabular-nums outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
          />
        </label>

        <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 self-end text-sm font-semibold text-dea-ink">
          <input
            type="checkbox"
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
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Descreva tecido, detalhes, cuidados..."
          className="rounded-lg border border-dea-line bg-dea-paper p-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
        Nota interna (visível apenas no admin)
        <textarea
          maxLength={4000}
          rows={2}
          value={internalNote}
          onChange={(event) => setInternalNote(event.target.value)}
          placeholder="Ex.: fornecedor, custo do lote, previsão de reposição..."
          className="rounded-lg border border-dea-line bg-dea-paper p-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
        />
      </label>

      <div className="border-t border-dea-line pt-5">
        <SizeMatrixEditor sizes={sizes} onChange={setSizes} />
      </div>

      <div className="flex flex-col gap-2 border-t border-dea-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-dea-ink">Tags</p>
          <Link href="/admin/tags" className="text-xs font-semibold text-dea-blue underline">
            Gerenciar tags
          </Link>
        </div>
        {selectableTags.length === 0 ? (
          <p className="text-sm text-dea-muted">Nenhuma tag cadastrada ainda.</p>
        ) : (
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">Selecionar tags</legend>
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
          </fieldset>
        )}
      </div>

      <div className="border-t border-dea-line pt-5">
        <ImageUploader images={images} onChange={setImages} multiple disabled={submitting} />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-dea-heart/30 bg-dea-heart/5 p-3 text-sm text-dea-heart"
        >
          <p className="font-semibold">{error}</p>
          {errors.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {errors.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-dea-line pt-5">
        <Button asChild variant="outline">
          <Link href="/admin">Cancelar</Link>
        </Button>
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          {submitting ? (submitStage ?? "Salvando...") : "Cadastrar produto"}
        </Button>
      </div>
    </form>
  );
}
