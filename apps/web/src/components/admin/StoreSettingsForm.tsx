"use client";

import { Check, Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { discardUploadedImagesAction, updateStoreSettingsAction } from "@/app/admin/actions";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type DraftImage, revokeDraftPreview } from "@/lib/admin/image-drafts";
import { uploadImageFile } from "@/lib/admin/uploads";
import type { AdminProduct, AdminStoreSettings } from "@/types/product";

interface StoreSettingsFormProps {
  initialSettings: AdminStoreSettings;
  products: AdminProduct[];
}

// O Radix não aceita item com valor vazio; este representa "sem destaque".
const NO_PRODUCT = "none";

export function StoreSettingsForm({ initialSettings, products }: StoreSettingsFormProps) {
  const router = useRouter();
  const [featuredProductId, setFeaturedProductId] = useState<string>(
    initialSettings.featuredProductId ?? "",
  );
  const [images, setImages] = useState<DraftImage[]>(
    initialSettings.featuredImageUrl
      ? [
          {
            localId: "current",
            source: "existing",
            url: initialSettings.featuredImageUrl,
            alt: initialSettings.featuredImageAlt ?? "",
          },
        ]
      : [],
  );
  const [saving, setSaving] = useState(false);
  const [savingStage, setSavingStage] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeProducts = products.filter((item) => item.deletedAt === null && item.active);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const customImage = images[0];
    if (customImage && customImage.alt.trim().length < 2) {
      setError("Informe o texto alternativo (mín. 2 caracteres) da imagem do banner.");
      return;
    }

    setSaving(true);
    let uploadedUrl: string | null = null;
    let nextUrl = customImage ? (customImage.source === "existing" ? customImage.url : null) : null;

    if (customImage?.source === "file") {
      setSavingStage("Enviando imagem...");
      const upload = await uploadImageFile(customImage.file, "store-settings");
      if (!upload.ok) {
        setSaving(false);
        setSavingStage(null);
        setError(upload.message);
        return;
      }
      uploadedUrl = upload.data.url;
      nextUrl = upload.data.url;
    }

    setSavingStage("Salvando...");
    const result = await updateStoreSettingsAction({
      featuredProductId: featuredProductId || null,
      featuredImageUrl: nextUrl,
      featuredImageAlt: customImage ? customImage.alt.trim() : null,
    });

    if (!result.ok) {
      if (uploadedUrl) {
        await discardUploadedImagesAction([uploadedUrl]);
      }
      setSaving(false);
      setSavingStage(null);
      setError(result.message);
      return;
    }

    if (customImage?.source === "file" && nextUrl) {
      revokeDraftPreview(customImage);
      setImages([
        {
          localId: customImage.localId,
          source: "existing",
          url: nextUrl,
          alt: customImage.alt.trim(),
        },
      ]);
    }

    setSaving(false);
    setSavingStage(null);
    setMessage("Destaque da home atualizado!");
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-6 rounded-xl border border-dea-sand bg-dea-cream p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="featured-product" className="text-sm font-semibold text-dea-ink">
          Produto em destaque na home
        </label>
        <Select
          value={
            activeProducts.some((product) => product.id === featuredProductId)
              ? featuredProductId
              : NO_PRODUCT
          }
          onValueChange={(value) => {
            if (value) setFeaturedProductId(value === NO_PRODUCT ? "" : value);
          }}
        >
          <SelectTrigger
            id="featured-product"
            aria-describedby="featured-product-help"
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_PRODUCT}>Nenhum (exibir banner institucional)</SelectItem>
            {activeProducts.map((product) => (
              <SelectItem key={product.id} value={product.id}>
                {product.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span id="featured-product-help" className="text-xs text-dea-muted">
          Se o produto ficar inativo ou sem estoque, a vitrine volta automaticamente ao banner
          institucional.
        </span>
      </div>

      <div className="border-t border-dea-line pt-5">
        <ImageUploader
          images={images}
          onChange={setImages}
          multiple={false}
          maxImages={1}
          disabled={saving}
          label="Imagem customizada do banner (opcional)"
        />
        <p className="mt-2 text-xs text-dea-muted">
          Se deixar vazio, a home usa automaticamente a imagem de capa do produto destaque.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-dea-heart">
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="inline-flex items-center gap-1 text-sm font-semibold text-dea-good"
        >
          <Check className="size-4" aria-hidden="true" /> {message}
        </p>
      )}

      <div className="flex justify-end border-t border-dea-line pt-4">
        <Button type="submit" size="lg" disabled={saving}>
          {saving ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {saving ? (savingStage ?? "Salvando...") : "Salvar destaque"}
        </Button>
      </div>
    </form>
  );
}
