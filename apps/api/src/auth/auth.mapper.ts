import type { AuthProvider, OAuthAccount, User } from "../generated/prisma/client.js";
import type { AuthUserResponse, LinkedProvider } from "./auth.schema.js";

const PROVIDER_ORDER: Record<AuthProvider, number> = {
  GOOGLE: 0,
  MICROSOFT: 1,
};

function toAddressResponse(user: User): AuthUserResponse["address"] {
  if (
    user.addressPostalCode === null ||
    user.addressStreet === null ||
    user.addressNumber === null ||
    user.addressNeighborhood === null ||
    user.addressCity === null ||
    user.addressState === null
  ) {
    return null;
  }

  return {
    postalCode: user.addressPostalCode,
    street: user.addressStreet,
    number: user.addressNumber,
    complement: user.addressComplement,
    neighborhood: user.addressNeighborhood,
    city: user.addressCity,
    state: user.addressState,
  };
}

function toLinkedProviders(oauthAccounts: OAuthAccount[]): LinkedProvider[] {
  return [...oauthAccounts]
    .sort((a, b) => PROVIDER_ORDER[a.provider] - PROVIDER_ORDER[b.provider])
    .map((account) => ({
      provider: account.provider,
      email: account.email,
    }));
}

export function toAuthUserResponse(
  user: User,
  oauthAccounts: OAuthAccount[] = [],
): AuthUserResponse {
  const providers = toLinkedProviders(oauthAccounts);

  return {
    id: user.id,
    name: user.name,
    role: user.role,
    email: providers[0]?.email ?? "",
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    address: toAddressResponse(user),
    providers,
  };
}
