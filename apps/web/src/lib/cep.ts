export interface CepAddress {
  postalCode: string;
  street: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface AddressFormFields {
  street: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export type ViaCepParseResult =
  | { status: "found"; address: CepAddress }
  | { status: "not_found" }
  | { status: "invalid" };

export type CepLookupResult =
  | { status: "found"; address: CepAddress }
  | { status: "not_found" }
  | { status: "invalid" }
  | { status: "unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Converte a resposta do ViaCEP no formato interno, distinguindo CEP inexistente de resposta inválida. */
export function parseViaCepResponse(raw: unknown): ViaCepParseResult {
  if (!isRecord(raw)) {
    return { status: "invalid" };
  }
  if (raw.erro === true || raw.erro === "true") {
    return { status: "not_found" };
  }

  const postalCode = asTrimmedString(raw.cep).replace(/\D/g, "");
  const street = asTrimmedString(raw.logradouro);
  const complement = asTrimmedString(raw.complemento);
  const neighborhood = asTrimmedString(raw.bairro);
  const city = asTrimmedString(raw.localidade);
  const state = asTrimmedString(raw.uf).toUpperCase();

  if (postalCode.length !== 8 || !city || !/^[A-Z]{2}$/.test(state)) {
    return { status: "invalid" };
  }

  return {
    status: "found",
    address: { postalCode, street, complement, neighborhood, city, state },
  };
}

/** Valida a resposta já normalizada pelo proxy `/api/cep/:cep`. */
export function parseCepAddressResponse(raw: unknown): CepAddress | null {
  if (!isRecord(raw)) {
    return null;
  }

  const postalCode = asTrimmedString(raw.postalCode).replace(/\D/g, "");
  const street = asTrimmedString(raw.street);
  const complement = asTrimmedString(raw.complement);
  const neighborhood = asTrimmedString(raw.neighborhood);
  const city = asTrimmedString(raw.city);
  const state = asTrimmedString(raw.state).toUpperCase();

  if (
    postalCode.length !== 8 ||
    !city ||
    !/^[A-Z]{2}$/.test(state) ||
    typeof raw.street !== "string" ||
    typeof raw.complement !== "string" ||
    typeof raw.neighborhood !== "string" ||
    typeof raw.city !== "string" ||
    typeof raw.state !== "string"
  ) {
    return null;
  }

  return { postalCode, street, complement, neighborhood, city, state };
}

/**
 * Sobrescreve os campos do formulário com os dados do ViaCEP.
 * Campos sem valor na resposta mantêm o que já estava preenchido; o número nunca é alterado.
 */
export function applyCepAddress(
  current: AddressFormFields,
  address: CepAddress,
): AddressFormFields {
  return {
    street: address.street || current.street,
    complement: address.complement || current.complement,
    neighborhood: address.neighborhood || current.neighborhood,
    city: address.city || current.city,
    state: address.state || current.state,
  };
}

export async function fetchAddressByPostalCode(
  postalCode: string,
  signal?: AbortSignal,
): Promise<CepLookupResult> {
  const digits = postalCode.replace(/\D/g, "");
  if (digits.length !== 8) {
    return { status: "invalid" };
  }

  try {
    const response = await fetch(`/api/cep/${digits}`, {
      method: "GET",
      cache: "no-store",
      signal,
    });
    if (response.status === 404) {
      return { status: "not_found" };
    }
    if (response.status === 400) {
      return { status: "invalid" };
    }
    if (!response.ok) {
      return { status: "unavailable" };
    }

    const address = parseCepAddressResponse(await response.json());
    return address ? { status: "found", address } : { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}
