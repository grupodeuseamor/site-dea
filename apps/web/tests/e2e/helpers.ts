import { randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";

/** Mesma origem e mesmos tokens aceitos por `mock-api.mjs`. */
export const API_ORIGIN = "http://127.0.0.1:3101";
export const CUSTOMER_ACCESS_TOKEN = "valid-access-token";
export const ADMIN_ACCESS_TOKEN = "admin-access-token";
export const REFRESH_TOKEN = "valid-refresh-token";

export async function signIn(context: BrowserContext, token = CUSTOMER_ACCESS_TOKEN) {
  await context.addCookies([
    {
      // Cada teste tem o próprio carrinho salvo na API simulada.
      name: "mock_cart",
      value: randomUUID(),
      domain: "127.0.0.1",
      path: "/",
      sameSite: "Lax",
    },
    {
      name: "dea_access",
      value: token,
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}
