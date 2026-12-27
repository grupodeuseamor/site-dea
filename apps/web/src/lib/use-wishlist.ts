"use client";

import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/api/browser";
import { readProblemDetails } from "@/lib/problem-details";
import type { WishlistItem } from "@/types/wishlist";

const LOAD_ERROR = "Não foi possível carregar seus interesses.";
const SAVE_ERROR = "Não foi possível salvar. Tente novamente.";

/** Lista de interesse de quem está logado; sem `userId`, não faz requisições. */
export function useWishlist(userId: string | undefined) {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback(async (response: Response) => {
    const data = (await response.json()) as { items: WishlistItem[] };
    setItems(data.items);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authFetch("/wishlist");
      if (response.ok) {
        await apply(response);
      } else {
        setError(LOAD_ERROR);
      }
    } catch {
      setError(LOAD_ERROR);
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    if (userId) {
      void load();
    } else {
      setItems([]);
    }
  }, [userId, load]);

  /** Devolve a mensagem de erro, ou `null` quando a API aceitou. */
  const change = useCallback(
    async (productSizeId: string, method: "PUT" | "DELETE", body?: { quantity: number }) => {
      try {
        const response = await authFetch(`/wishlist/items/${productSizeId}`, { method, body });
        if (!response.ok) {
          const problem = await readProblemDetails(response);
          return problem.detail ?? SAVE_ERROR;
        }
        await apply(response);
        return null;
      } catch {
        return SAVE_ERROR;
      }
    },
    [apply],
  );

  const save = useCallback(
    (productSizeId: string, quantity: number) => change(productSizeId, "PUT", { quantity }),
    [change],
  );
  const remove = useCallback((productSizeId: string) => change(productSizeId, "DELETE"), [change]);

  return { items, loading, error, load, save, remove };
}
