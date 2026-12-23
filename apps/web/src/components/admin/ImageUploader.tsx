"use client";

import { ArrowDown, ArrowUp, Trash2, Upload } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  ACCEPTED_IMAGE_MIME_TYPES,
  ACCEPTED_IMAGE_TYPES,
  createFileDraft,
  type DraftImage,
  MAX_IMAGE_SIZE_BYTES,
  MAX_PRODUCT_IMAGES,
  revokeDraftPreview,
} from "@/lib/admin/image-drafts";

export type { DraftImage };

interface ImageUploaderProps {
  images: DraftImage[];
  onChange: (images: DraftImage[]) => void;
  multiple?: boolean;
  maxImages?: number;
  label?: string;
  disabled?: boolean;
}

export function ImageUploader({
  images,
  onChange,
  multiple = true,
  maxImages = MAX_PRODUCT_IMAGES,
  label = "Imagens do produto",
  disabled = false,
}: ImageUploaderProps) {
  const inputId = useId();
  const [error, setError] = useState<string | null>(null);
  const currentImagesRef = useRef(images);
  currentImagesRef.current = images;

  useEffect(
    () => () => {
      for (const image of currentImagesRef.current) {
        revokeDraftPreview(image);
      }
    },
    [],
  );

  const limitReached = multiple && images.length >= maxImages;

  function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    setError(null);
    const errors: string[] = [];

    if (!multiple) {
      const file = files[0];
      if (!file) return;
      if (
        !ACCEPTED_IMAGE_MIME_TYPES.includes(file.type as (typeof ACCEPTED_IMAGE_MIME_TYPES)[number])
      ) {
        setError("Formato inválido. Envie apenas JPG, PNG, WebP ou GIF.");
        return;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        setError(`"${file.name}" ultrapassa o limite de 5 MB.`);
        return;
      }
      for (const previous of images) {
        revokeDraftPreview(previous);
      }
      onChange([createFileDraft(file)]);
      return;
    }

    const remaining = Math.max(0, maxImages - images.length);
    if (remaining === 0) {
      setError(`Limite de ${maxImages} imagens atingido.`);
      return;
    }

    const candidates = files.slice(0, remaining);
    if (files.length > remaining) {
      errors.push(`Limite de ${maxImages} imagens: apenas ${remaining} arquivo(s) adicionado(s).`);
    }

    const added: DraftImage[] = [];
    for (const file of candidates) {
      if (
        !ACCEPTED_IMAGE_MIME_TYPES.includes(file.type as (typeof ACCEPTED_IMAGE_MIME_TYPES)[number])
      ) {
        errors.push(`"${file.name}": formato inválido. Use JPG, PNG, WebP ou GIF.`);
        continue;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        errors.push(`"${file.name}" ultrapassa o limite de 5 MB.`);
        continue;
      }
      added.push(createFileDraft(file));
    }

    if (added.length > 0) {
      onChange([...images, ...added]);
    }
    if (errors.length > 0) {
      setError(errors.join(" "));
    }
  }

  function move(index: number, delta: -1 | 1) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(index, 1);
    if (!moved) return;
    copy.splice(nextIndex, 0, moved);
    onChange(copy);
  }

  function updateAlt(localId: string, alt: string) {
    onChange(images.map((img) => (img.localId === localId ? { ...img, alt } : img)));
  }

  function remove(localId: string) {
    const target = images.find((img) => img.localId === localId);
    if (target) {
      revokeDraftPreview(target);
    }
    setError(null);
    onChange(images.filter((img) => img.localId !== localId));
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-semibold text-dea-ink">
          {label}
        </label>
        <span className="text-xs text-dea-muted">
          JPG, PNG, WebP ou GIF (máx. 5 MB){multiple ? ` · ${images.length}/${maxImages}` : ""}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          id={inputId}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES}
          multiple={multiple}
          disabled={disabled || limitReached}
          onChange={handleFiles}
          className="sr-only"
        />
        <Button asChild variant="outline" disabled={disabled || limitReached}>
          <label htmlFor={inputId} className="cursor-pointer">
            <Upload aria-hidden="true" />
            {multiple ? "Escolher imagens" : "Escolher imagem"}
          </label>
        </Button>
        {multiple && images.length > 0 && (
          <span className="text-xs text-dea-muted">A 1ª imagem é usada como capa na vitrine.</span>
        )}
        {limitReached && (
          <span className="text-xs font-semibold text-dea-muted">
            Limite de {maxImages} imagens atingido.
          </span>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-dea-heart/30 bg-dea-heart/5 p-3 text-sm text-dea-heart"
        >
          {error}
        </p>
      )}

      {images.length > 0 && (
        <ul className="flex flex-col gap-3">
          {images.map((image, index) => (
            <li
              key={image.localId}
              className="flex flex-col gap-3 rounded-lg border border-dea-line bg-dea-paper p-3 sm:flex-row sm:items-center"
            >
              <div className="relative size-20 shrink-0 overflow-hidden rounded-md bg-dea-sand">
                {image.source === "file" ? (
                  // Preview local: blob URLs não passam pelo otimizador do next/image.
                  // biome-ignore lint/performance/noImgElement: preview local via URL.createObjectURL
                  <img
                    src={image.previewUrl}
                    alt={image.alt || `Imagem ${index + 1}`}
                    className="size-full object-cover"
                  />
                ) : (
                  <Image
                    src={image.url}
                    alt={image.alt || `Imagem ${index + 1}`}
                    fill
                    unoptimized
                    sizes="80px"
                    className="object-cover"
                  />
                )}
                {multiple && index === 0 && (
                  <span className="absolute bottom-1 left-1 rounded-sm bg-dea-blue px-1.5 py-0.5 text-xs font-semibold text-dea-cream">
                    Capa
                  </span>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <label className="text-xs font-semibold text-dea-muted">
                  Texto alternativo (alt) *
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={240}
                    disabled={disabled}
                    value={image.alt}
                    onChange={(event) => updateAlt(image.localId, event.target.value)}
                    placeholder="Descreva a foto para acessibilidade"
                    className="mt-1 min-h-11 w-full rounded-lg border border-dea-line bg-dea-cream px-3 text-sm font-normal text-dea-ink outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
                  />
                </label>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {multiple && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      disabled={disabled || index === 0}
                      onClick={() => move(index, -1)}
                      aria-label={`Mover imagem ${index + 1} para cima`}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      disabled={disabled || index === images.length - 1}
                      onClick={() => move(index, 1)}
                      aria-label={`Mover imagem ${index + 1} para baixo`}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-dea-heart"
                  disabled={disabled}
                  onClick={() => remove(image.localId)}
                  aria-label={`Remover imagem ${index + 1}`}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
