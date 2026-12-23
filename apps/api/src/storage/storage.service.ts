import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env.schema.js";
import { getMeter, withSpan } from "../telemetry/telemetry.js";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  type AllowedImageMimeType,
  MAX_IMAGE_SIZE_BYTES,
  type UploadFolder,
  type UploadImageResponse,
} from "./storage.schema.js";

const MIME_TO_EXT: Record<AllowedImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const EXT_TO_MIME: Record<string, AllowedImageMimeType> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

const MANAGED_MEDIA_PATH_PATTERN =
  /\/api\/v1\/media\/((?:products|store-settings)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|gif))$/i;

const storageOperationCount = getMeter().createCounter("storage.operation.count", {
  description: "Total de operações executadas no storage S3",
});

export interface UploadedFileLike {
  originalname?: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface MediaStreamResult {
  stream: Readable;
  contentType: string;
  contentLength?: number;
  etag?: string;
}

/** Detecta o MIME real da imagem pelos magic bytes para evitar arquivos disfarçados. */
export function detectImageMimeType(buffer: Buffer): AllowedImageMimeType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "image/gif";
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export function extractManagedStorageKey(url: string): string | null {
  try {
    const pathname = url.startsWith("/") ? (url.split("?")[0] ?? url) : new URL(url).pathname;
    const match = MANAGED_MEDIA_PATH_PATTERN.exec(pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3Client: S3Client | null;
  private readonly bucket: string | null;
  private readonly prefix: string | null;
  private readonly publicApiUrl: string;

  constructor(private readonly config: ConfigService<Env, true>) {
    this.publicApiUrl = this.config.get("PUBLIC_API_URL", { infer: true });
    this.prefix = this.config.get("S3_BUCKET_PREFIX", { infer: true }) ?? null;

    const endpoint = this.config.get("S3_ENDPOINT", { infer: true });
    const region = this.config.get("S3_REGION", { infer: true });
    const bucket = this.config.get("S3_BUCKET", { infer: true });
    const accessKeyId = this.config.get("S3_ACCESS_KEY_ID", { infer: true });
    const secretAccessKey = this.config.get("S3_SECRET_ACCESS_KEY", { infer: true });

    if (endpoint && bucket && accessKeyId && secretAccessKey) {
      this.bucket = bucket;
      this.s3Client = new S3Client({
        endpoint,
        region,
        forcePathStyle: true,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
    } else {
      this.bucket = null;
      this.s3Client = null;
    }
  }

  get isConfigured(): boolean {
    return this.s3Client !== null && this.bucket !== null;
  }

  async uploadImage(
    file: UploadedFileLike | undefined,
    folder: UploadFolder,
  ): Promise<UploadImageResponse> {
    if (!file?.buffer || file.buffer.length === 0) {
      throw new BadRequestException("Envie um arquivo de imagem no campo 'file'.");
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES || file.buffer.length > MAX_IMAGE_SIZE_BYTES) {
      throw new BadRequestException("A imagem deve ter no máximo 5 MB.");
    }

    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype as AllowedImageMimeType)) {
      throw new BadRequestException("Formato inválido. Envie apenas JPG, PNG, WebP ou GIF.");
    }

    const detectedMime = detectImageMimeType(file.buffer);
    if (!detectedMime || detectedMime !== file.mimetype) {
      throw new BadRequestException("O conteúdo do arquivo não corresponde a uma imagem válida.");
    }

    const { client, bucket } = this.requireClient();
    const ext = MIME_TO_EXT[detectedMime];
    const relativeKey = `${folder}/${randomUUID()}.${ext}`;
    const objectKey = this.toBucketKey(relativeKey);

    return withSpan(
      "storage.service.uploadImage",
      { "storage.operation": "upload", "storage.folder": folder },
      async () => {
        try {
          await client.send(
            new PutObjectCommand({
              Bucket: bucket,
              Key: objectKey,
              Body: file.buffer,
              ContentType: detectedMime,
              CacheControl: "public, max-age=31536000, immutable",
            }),
          );
          storageOperationCount.add(1, { operation: "upload", status: "ok" });
        } catch (error) {
          storageOperationCount.add(1, { operation: "upload", status: "error" });
          this.logger.error({ err: error, folder }, "Falha ao enviar imagem para o bucket S3");
          throw new ServiceUnavailableException("Não foi possível enviar a imagem no momento.");
        }

        const url = `${this.publicApiUrl}/api/v1/media/${relativeKey}`;
        this.logger.log(
          { key: objectKey, contentType: detectedMime, sizeBytes: file.buffer.length },
          "Imagem enviada ao bucket",
        );

        return {
          key: objectKey,
          url,
          contentType: detectedMime,
          sizeBytes: file.buffer.length,
        };
      },
    );
  }

  async getObjectStream(folder: UploadFolder, filename: string): Promise<MediaStreamResult> {
    const { client, bucket } = this.requireClient();
    const relativeKey = `${folder}/${filename}`;
    const objectKey = this.toBucketKey(relativeKey);

    return withSpan(
      "storage.service.getObjectStream",
      { "storage.operation": "read", "storage.folder": folder },
      async () => {
        try {
          const response = await client.send(
            new GetObjectCommand({
              Bucket: bucket,
              Key: objectKey,
            }),
          );

          if (!response.Body) {
            throw new NotFoundException("Imagem não encontrada.");
          }

          storageOperationCount.add(1, { operation: "read", status: "ok" });

          const ext = filename.split(".").pop()?.toLowerCase() ?? "";
          const fallbackMime = EXT_TO_MIME[ext] ?? "application/octet-stream";

          return {
            stream: response.Body as Readable,
            contentType: response.ContentType ?? fallbackMime,
            contentLength: response.ContentLength,
            etag: response.ETag,
          };
        } catch (error) {
          if (error instanceof NotFoundException) {
            throw error;
          }

          const s3Error = error as { name?: string; $metadata?: { httpStatusCode?: number } };
          if (s3Error.name === "NoSuchKey" || s3Error.$metadata?.httpStatusCode === 404) {
            storageOperationCount.add(1, { operation: "read", status: "not_found" });
            throw new NotFoundException("Imagem não encontrada.");
          }

          storageOperationCount.add(1, { operation: "read", status: "error" });
          this.logger.error({ err: error, key: objectKey }, "Falha ao ler imagem do bucket S3");
          throw new ServiceUnavailableException("Não foi possível carregar a imagem no momento.");
        }
      },
    );
  }

  async deleteObjectByUrlIfManaged(url: string): Promise<boolean> {
    const relativeKey = extractManagedStorageKey(url);
    if (!relativeKey) {
      return false;
    }
    const key = this.toBucketKey(relativeKey);

    if (!this.s3Client || !this.bucket) {
      this.logger.warn({ key }, "Remoção de objeto ignorada: S3 não configurado");
      return false;
    }

    const client = this.s3Client;
    const bucket = this.bucket;

    return withSpan(
      "storage.service.deleteObjectByUrlIfManaged",
      { "storage.operation": "delete" },
      async () => {
        try {
          await client.send(
            new DeleteObjectCommand({
              Bucket: bucket,
              Key: key,
            }),
          );
          storageOperationCount.add(1, { operation: "delete", status: "ok" });
          this.logger.log({ key }, "Imagem removida do bucket");
          return true;
        } catch (error) {
          storageOperationCount.add(1, { operation: "delete", status: "error" });
          this.logger.warn({ err: error, key }, "Falha ao remover imagem do bucket S3");
          return false;
        }
      },
    );
  }

  toBucketKey(relativeKey: string): string {
    return this.prefix ? `${this.prefix}/${relativeKey}` : relativeKey;
  }

  private requireClient(): { client: S3Client; bucket: string } {
    if (!this.s3Client || !this.bucket) {
      throw new ServiceUnavailableException(
        "O armazenamento de imagens (S3) não está configurado neste ambiente.",
      );
    }
    return { client: this.s3Client, bucket: this.bucket };
  }
}
