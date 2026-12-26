export const MAX_PRODUCT_IMAGES = 5;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const ACCEPTED_IMAGE_TYPES = ACCEPTED_IMAGE_MIME_TYPES.join(",");

export function getImageFileIssue(file: File): "format" | "size" | null {
  if (!ACCEPTED_IMAGE_MIME_TYPES.includes(file.type)) return "format";
  if (file.size > MAX_IMAGE_SIZE_BYTES) return "size";
  return null;
}

export function imageTooLargeMessage(fileName: string): string {
  return `"${fileName}" ultrapassa o limite de 5 MB.`;
}

export interface ExistingDraftImage {
  localId: string;
  source: "existing";
  url: string;
  alt: string;
}

export interface FileDraftImage {
  localId: string;
  source: "file";
  file: File;
  previewUrl: string;
  alt: string;
}

export type DraftImage = ExistingDraftImage | FileDraftImage;

export function defaultAltFromFilename(name: string): string {
  return name
    .replace(/\.[^.]+$/, "")
    .replaceAll(/[-_]+/g, " ")
    .trim();
}

export function createFileDraft(file: File): FileDraftImage {
  const alt = defaultAltFromFilename(file.name);
  return {
    localId: crypto.randomUUID(),
    source: "file",
    file,
    previewUrl: URL.createObjectURL(file),
    alt: alt.length >= 2 ? alt.slice(0, 240) : "",
  };
}

export function revokeDraftPreview(image: DraftImage): void {
  if (image.source === "file") {
    URL.revokeObjectURL(image.previewUrl);
  }
}
