import type { CookieOptions, Request, Response } from "express";
import {
  ACCESS_COOKIE_NAME,
  ACCESS_COOKIE_PATH,
  AUTH_COOKIE_PATH,
  OAUTH_TRANSACTION_COOKIE_NAME,
  OAUTH_TRANSACTION_TTL_SECONDS,
  REFRESH_COOKIE_NAME,
} from "./auth.constants.js";

export interface CookieSecurityOptions {
  secure: boolean;
}

function baseCookieOptions(secure: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure,
  };
}

export function readCookie(request: Request, name: string): string | undefined {
  const cookies = request.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function setAccessCookie(
  response: Response,
  token: string,
  maxAgeSeconds: number,
  security: CookieSecurityOptions,
): void {
  response.cookie(ACCESS_COOKIE_NAME, token, {
    ...baseCookieOptions(security.secure),
    path: ACCESS_COOKIE_PATH,
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)) * 1000,
  });
}

export function setRefreshCookie(
  response: Response,
  token: string,
  maxAgeSeconds: number,
  security: CookieSecurityOptions,
): void {
  response.cookie(REFRESH_COOKIE_NAME, token, {
    ...baseCookieOptions(security.secure),
    path: AUTH_COOKIE_PATH,
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)) * 1000,
  });
}

export function setOAuthTransactionCookie(
  response: Response,
  token: string,
  security: CookieSecurityOptions,
): void {
  response.cookie(OAUTH_TRANSACTION_COOKIE_NAME, token, {
    ...baseCookieOptions(security.secure),
    path: AUTH_COOKIE_PATH,
    maxAge: OAUTH_TRANSACTION_TTL_SECONDS * 1000,
  });
}

export function clearOAuthTransactionCookie(
  response: Response,
  security: CookieSecurityOptions,
): void {
  response.clearCookie(OAUTH_TRANSACTION_COOKIE_NAME, {
    ...baseCookieOptions(security.secure),
    path: AUTH_COOKIE_PATH,
  });
}

export function clearAuthCookies(response: Response, security: CookieSecurityOptions): void {
  const options = baseCookieOptions(security.secure);
  response.clearCookie(ACCESS_COOKIE_NAME, { ...options, path: ACCESS_COOKIE_PATH });
  response.clearCookie(REFRESH_COOKIE_NAME, { ...options, path: AUTH_COOKIE_PATH });
}
