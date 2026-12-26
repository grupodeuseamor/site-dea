import type { AuthFlowErrorCode } from "./auth.schema.js";

/** Erro esperado do fluxo OAuth; o controller o converte em redirecionamento para /login. */
export class AuthFlowError extends Error {
  constructor(readonly code: AuthFlowErrorCode) {
    super(`Falha no fluxo de autenticação (${code}).`);
    this.name = "AuthFlowError";
  }
}
