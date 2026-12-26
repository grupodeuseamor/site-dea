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

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Formata telefone brasileiro (DDD + 8 ou 9 dígitos) para exibição. */
export function formatPhone(value: string): string {
  const digits = digitsOnly(value).slice(0, 11);
  if (digits.length === 0) {
    return "";
  }
  if (digits.length <= 2) {
    return `(${digits}`;
  }
  const areaCode = digits.slice(0, 2);
  const rest = digits.slice(2);
  if (rest.length <= 4) {
    return `(${areaCode}) ${rest}`;
  }
  if (rest.length <= 8) {
    return `(${areaCode}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
  }
  return `(${areaCode}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
}

/** Formata CEP brasileiro (8 dígitos) para exibição. */
export function formatPostalCode(value: string): string {
  const digits = digitsOnly(value).slice(0, 8);
  if (digits.length <= 5) {
    return digits;
  }
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}
