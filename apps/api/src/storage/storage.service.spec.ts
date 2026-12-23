import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { describe, expect, it } from "vitest";
import type { Env } from "../config/env.schema.js";
import {
  detectImageMimeType,
  extractManagedStorageKey,
  StorageService,
} from "./storage.service.js";

function makeConfig(overrides: Partial<Env> = {}): ConfigService<Env, true> {
  const values: Record<string, unknown> = {
    PUBLIC_API_URL: "http://localhost:3001",
    S3_ENDPOINT: undefined,
    S3_REGION: "auto",
    S3_BUCKET: undefined,
    S3_BUCKET_PREFIX: undefined,
    S3_ACCESS_KEY_ID: undefined,
    S3_SECRET_ACCESS_KEY: undefined,
    ...overrides,
  };

  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService<Env, true>;
}

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const GIF_HEADER = Buffer.from("GIF89a\x01\x00\x01\x00", "binary");
const WEBP_HEADER = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "binary");

describe("StorageService helpers", () => {
  it("detecta magic bytes de PNG, JPEG, GIF e WebP e rejeita outros formatos", () => {
    expect(detectImageMimeType(PNG_HEADER)).toBe("image/png");
    expect(detectImageMimeType(JPEG_HEADER)).toBe("image/jpeg");
    expect(detectImageMimeType(GIF_HEADER)).toBe("image/gif");
    expect(detectImageMimeType(WEBP_HEADER)).toBe("image/webp");
    expect(detectImageMimeType(Buffer.from("<html>fake</html>"))).toBeNull();
  });

  it("extrai chave gerenciada apenas de URLs válidas do endpoint de mídia", () => {
    const id = "01950000-0000-7000-8000-000000000123";
    expect(extractManagedStorageKey(`http://localhost:3001/api/v1/media/products/${id}.webp`)).toBe(
      `products/${id}.webp`,
    );
    expect(
      extractManagedStorageKey(`https://api.dea.org/api/v1/media/store-settings/${id}.png`),
    ).toBe(`store-settings/${id}.png`);
    expect(extractManagedStorageKey("https://cdn.externo.com/foto.jpg")).toBeNull();
    expect(extractManagedStorageKey("http://localhost:3001/api/v1/media/../secret.jpg")).toBeNull();
  });
});

describe("StorageService", () => {
  it("rejeita arquivo vazio, MIME inválido ou conteúdo disfarçado", async () => {
    const service = new StorageService(makeConfig());

    await expect(service.uploadImage(undefined, "products")).rejects.toThrow(BadRequestException);
    await expect(
      service.uploadImage(
        { mimetype: "text/html", size: 10, buffer: Buffer.from("<html></html>") },
        "products",
      ),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.uploadImage(
        { mimetype: "image/png", size: 10, buffer: Buffer.from("nao e png!!") },
        "products",
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("lança ServiceUnavailableException quando S3 não está configurado", async () => {
    const service = new StorageService(makeConfig());
    expect(service.isConfigured).toBe(false);

    await expect(
      service.uploadImage(
        { mimetype: "image/png", size: PNG_HEADER.length, buffer: PNG_HEADER },
        "products",
      ),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it("aplica S3_BUCKET_PREFIX na chave do objeto sem alterar a URL pública", () => {
    const withoutPrefix = new StorageService(makeConfig());
    expect(withoutPrefix.toBucketKey("products/abc.png")).toBe("products/abc.png");

    const withPrefix = new StorageService(makeConfig({ S3_BUCKET_PREFIX: "local" }));
    expect(withPrefix.toBucketKey("products/abc.png")).toBe("local/products/abc.png");
  });
});
