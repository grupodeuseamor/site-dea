import { z } from "zod";

export const uuidSchema = z.uuid();

export const uuidParamSchema = z.object({
  id: uuidSchema,
});

export type UuidParam = z.infer<typeof uuidParamSchema>;

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "O endereço na URL deve conter apenas letras minúsculas, números e hífens.",
  );

export const slugParamSchema = z.object({
  slug: slugSchema,
});

export type SlugParam = z.infer<typeof slugParamSchema>;

export const booleanQuerySchema = z.enum(["true", "false"]).transform((value) => value === "true");

export const imageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine(
    (value) =>
      value.startsWith("https://") || value.startsWith("http://") || value.startsWith("/images/"),
    "URL da imagem deve começar com https://, http:// ou /images/.",
  );

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}
