import { z } from "zod";
import { uuidSchema } from "../common/validation/common.schema.js";

export const BRAZILIAN_STATE_CODES = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

export const brazilianStateSchema = z.enum(BRAZILIAN_STATE_CODES);

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export const phoneSchema = z
  .string()
  .trim()
  .transform(digitsOnly)
  .pipe(z.string().regex(/^\d{10,11}$/, "O telefone deve conter DDD e 8 ou 9 dígitos."));

export const postalCodeSchema = z
  .string()
  .trim()
  .transform(digitsOnly)
  .pipe(z.string().regex(/^\d{8}$/, "O CEP deve conter 8 dígitos."));

export const addressInputSchema = z
  .object({
    postalCode: postalCodeSchema,
    street: z.string().trim().min(1, "Informe o logradouro.").max(160),
    number: z.string().trim().min(1, "Informe o número.").max(20),
    complement: z
      .string()
      .trim()
      .max(80)
      .nullable()
      .transform((value) => (value ? value : null)),
    neighborhood: z.string().trim().min(1, "Informe o bairro.").max(80),
    city: z.string().trim().min(1, "Informe a cidade.").max(80),
    state: brazilianStateSchema,
  })
  .strict();

export const addressResponseSchema = z.object({
  postalCode: z.string(),
  street: z.string(),
  number: z.string(),
  complement: z.string().nullable(),
  neighborhood: z.string(),
  city: z.string(),
  state: z.string(),
});

export const linkedProviderSchema = z.object({
  provider: z.enum(["GOOGLE", "MICROSOFT"]),
  email: z.string(),
});

export const userRoleSchema = z.enum(["CUSTOMER", "ADMIN"]);

export const authUserResponseSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  role: userRoleSchema,
  email: z.string(),
  avatarUrl: z.string().nullable(),
  phone: z.string().nullable(),
  address: addressResponseSchema.nullable(),
  providers: z.array(linkedProviderSchema),
});

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "O nome deve ter ao menos 2 caracteres.")
      .max(120, "O nome deve ter no máximo 120 caracteres."),
    phone: phoneSchema.nullable(),
    address: addressInputSchema.nullable(),
  })
  .strict();

export type AddressInput = z.infer<typeof addressInputSchema>;
export type LinkedProvider = z.infer<typeof linkedProviderSchema>;
export type UserRole = z.infer<typeof userRoleSchema>;
export type AuthUserResponse = z.infer<typeof authUserResponseSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const authFlowErrorCodeSchema = z.enum([
  "google_indisponivel",
  "login_cancelado",
  "email_nao_verificado",
  "conta_existente",
  "sessao_invalida",
  "erro_inesperado",
]);

export type AuthFlowErrorCode = z.infer<typeof authFlowErrorCodeSchema>;
