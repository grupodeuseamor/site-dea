"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  type AuthUser,
  getPublicApiBaseUrl,
  isAuthUser,
  type UpdateProfileInput,
} from "@/lib/auth";
import { readProblemDetails } from "@/lib/problem-details";

export interface UpdateProfileResult {
  ok: boolean;
  message?: string;
  errors?: string[];
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  logout: () => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<UpdateProfileResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface MeResult {
  ok: boolean;
  unauthorized: boolean;
  user: AuthUser | null;
}

async function fetchMe(baseUrl: string): Promise<MeResult> {
  try {
    const response = await fetch(`${baseUrl}/api/v1/auth/me`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    if (response.status === 401) {
      return { ok: false, unauthorized: true, user: null };
    }
    if (!response.ok) {
      return { ok: false, unauthorized: false, user: null };
    }
    const data: unknown = await response.json();
    return isAuthUser(data)
      ? { ok: true, unauthorized: false, user: data }
      : { ok: false, unauthorized: false, user: null };
  } catch {
    return { ok: false, unauthorized: false, user: null };
  }
}

let refreshInFlight: Promise<unknown> | null = null;

function refreshSession(baseUrl: string): Promise<unknown> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

async function loadSession(baseUrl: string | null): Promise<AuthUser | null> {
  if (!baseUrl) {
    return null;
  }

  const firstAttempt = await fetchMe(baseUrl);
  if (firstAttempt.ok) {
    return firstAttempt.user;
  }
  if (!firstAttempt.unauthorized) {
    return null;
  }

  const refreshed = await refreshSession(baseUrl);
  if (refreshed !== true) {
    return null;
  }

  const secondAttempt = await fetchMe(baseUrl);
  return secondAttempt.ok ? secondAttempt.user : null;
}

let sessionLoadInFlight: Promise<AuthUser | null> | null = null;

function loadSessionOnce(baseUrl: string | null): Promise<AuthUser | null> {
  if (!sessionLoadInFlight) {
    sessionLoadInFlight = loadSession(baseUrl).finally(() => {
      sessionLoadInFlight = null;
    });
  }
  return sessionLoadInFlight;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void loadSessionOnce(getPublicApiBaseUrl()).then((sessionUser) => {
      if (!active) {
        return;
      }
      setUser(sessionUser);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    const baseUrl = getPublicApiBaseUrl();
    try {
      if (baseUrl) {
        await fetch(`${baseUrl}/api/v1/auth/logout`, {
          method: "POST",
          credentials: "include",
        });
      }
    } catch {
      // Mesmo sem rede, o estado local é limpo.
    } finally {
      setUser(null);
    }
  }, []);

  const updateProfile = useCallback(
    async (input: UpdateProfileInput): Promise<UpdateProfileResult> => {
      const baseUrl = getPublicApiBaseUrl();
      if (!baseUrl) {
        return {
          ok: false,
          message:
            "Não foi possível salvar as alterações porque a API pública não está configurada.",
        };
      }

      const send = () =>
        fetch(`${baseUrl}/api/v1/auth/me`, {
          method: "PATCH",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });

      try {
        let response = await send();
        if (response.status === 401) {
          const refreshed = await refreshSession(baseUrl);
          if (refreshed === true) {
            response = await send();
          }
        }

        if (response.status === 401) {
          setUser(null);
          return { ok: false, message: "Sua sessão expirou. Entre novamente." };
        }

        if (!response.ok) {
          const problem = await readProblemDetails(response);
          return {
            ok: false,
            message: problem.detail ?? "Não foi possível salvar as alterações. Tente novamente.",
            errors: problem.errors,
          };
        }

        const data: unknown = await response.json();
        if (!isAuthUser(data)) {
          return { ok: false, message: "Resposta inválida da API." };
        }

        setUser(data);
        return { ok: true };
      } catch {
        return { ok: false, message: "Não foi possível salvar as alterações. Tente novamente." };
      }
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, logout, updateProfile }),
    [user, loading, logout, updateProfile],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser usado dentro de <AuthProvider>.");
  }
  return context;
}
