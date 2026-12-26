import type { UploadedImage } from "@/types/product";
import type { DraftImage } from "./image-drafts";
import { imageTooLargeMessage, MAX_IMAGE_SIZE_BYTES } from "./image-drafts";

export type UploadFolder = "products" | "store-settings";

export interface UploadImageFailure {
  ok: false;
  message: string;
}

export async function uploadImageFile(
  file: File,
  folder: UploadFolder,
): Promise<{ ok: true; data: UploadedImage } | UploadImageFailure> {
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return { ok: false, message: imageTooLargeMessage(file.name) };
  }

  const formData = new FormData();
  formData.set("file", file);
  formData.set("folder", folder);

  try {
    const response = await fetch("/api/admin/uploads/images", {
      method: "POST",
      body: formData,
    });

    const payload = (await response.json().catch(() => null)) as
      | (UploadedImage & { detail?: string; message?: string })
      | null;

    if (!response.ok || !payload?.url) {
      return {
        ok: false,
        message:
          payload?.detail ?? payload?.message ?? `Falha ao enviar "${file.name}". Tente novamente.`,
      };
    }

    return { ok: true, data: payload };
  } catch {
    return {
      ok: false,
      message: `Não foi possível enviar "${file.name}". Verifique se a API está no ar.`,
    };
  }
}

export type DraftUploadResult =
  | { ok: true; urls: Map<string, string> }
  | { ok: false; message: string; uploadedUrls: string[] };

/**
 * Envia ao bucket somente os drafts que ainda são arquivos locais.
 * Em caso de falha, devolve as URLs já enviadas para que o chamador faça o rollback.
 */
export async function uploadDraftImages(
  images: DraftImage[],
  folder: UploadFolder,
  onProgress?: (current: number, total: number) => void,
): Promise<DraftUploadResult> {
  const fileDrafts = images.filter((image) => image.source === "file");
  const urls = new Map<string, string>();
  const uploadedUrls: string[] = [];

  for (const [index, draft] of fileDrafts.entries()) {
    onProgress?.(index + 1, fileDrafts.length);
    const result = await uploadImageFile(draft.file, folder);
    if (!result.ok) {
      return { ok: false, message: result.message, uploadedUrls };
    }
    urls.set(draft.localId, result.data.url);
    uploadedUrls.push(result.data.url);
  }

  return { ok: true, urls };
}
