"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { authFetch } from "@/lib/api/browser";
import type { CartItem } from "@/types/cart";
import { PRODUCT_SIZE_TYPES, type ProductSizeType } from "@/types/product";

const STORAGE_KEY = "@dea:cart";
const MAX_QUANTITY = 99;
const VALID_SIZES = new Set<string>(PRODUCT_SIZE_TYPES);

/** Aviso para o cliente revisar o carrinho. */
export interface CartNotice {
  message: string;
  details: string[];
}

interface ServerCart {
  items: Omit<CartItem, "key">[];
  notices: string[];
  hadItems?: boolean;
}

const MERGED_MESSAGE =
  "Juntamos os itens deste aparelho com o seu carrinho salvo. Revise antes de confirmar.";
const CHANGED_MESSAGE = "Seu carrinho mudou. Revise antes de confirmar.";
const SYNC_ERROR = "Não foi possível sincronizar o carrinho com a sua conta.";

type AddItemInput = Omit<CartItem, "key" | "quantity"> & { quantity?: number };

interface CartContextValue {
  items: CartItem[];
  /** `false` até o carrinho ser lido (navegador ou conta); evita hydration mismatch. */
  hydrated: boolean;
  totalItems: number;
  /** Soma dos itens em centavos. */
  totalPrice: number;
  addItem: (item: AddItemInput) => void;
  updateQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clear: () => void;
  /** Busca de novo o carrinho da conta (outro aparelho, mudança de estoque). */
  refresh: () => void;
  notice: CartNotice | null;
  dismissNotice: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function clampQuantity(quantity: number, stockQuantity: number) {
  const ceiling = Math.max(1, Math.min(MAX_QUANTITY, Math.floor(stockQuantity)));
  return Math.min(ceiling, Math.max(1, Math.floor(quantity)));
}

/** Confere o contrato atual do carrinho; dados legados ou corrompidos são descartados. */
function isCartItem(value: unknown): value is CartItem {
  const item = value as Partial<CartItem> | null;
  return (
    typeof item?.key === "string" &&
    typeof item.productId === "string" &&
    typeof item.productSizeId === "string" &&
    typeof item.slug === "string" &&
    typeof item.name === "string" &&
    typeof item.size === "string" &&
    VALID_SIZES.has(item.size as ProductSizeType) &&
    typeof item.priceCents === "number" &&
    Number.isFinite(item.priceCents) &&
    item.priceCents >= 0 &&
    typeof item.stockQuantity === "number" &&
    Number.isFinite(item.stockQuantity) &&
    item.stockQuantity >= 1 &&
    typeof item.quantity === "number" &&
    Number.isFinite(item.quantity) &&
    item.quantity >= 1
  );
}

function readStorage(): CartItem[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter(isCartItem).map((item) => ({
          ...item,
          quantity: clampQuantity(item.quantity, item.stockQuantity),
        }))
      : [];
  } catch {
    return [];
  }
}

async function requestCart(
  path: string,
  options?: Parameters<typeof authFetch>[1],
): Promise<ServerCart> {
  const response = await authFetch(path, options);
  if (!response.ok) throw new Error(`Carrinho: resposta ${response.status}`);
  return (await response.json()) as ServerCart;
}

const fromServer = (cart: ServerCart): CartItem[] =>
  cart.items.map((item) => ({ ...item, key: item.productSizeId }));

function clearStorage() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sem armazenamento não há o que limpar.
  }
}

/**
 * Sem login, o carrinho vive no `localStorage`. Com login, o banco é a fonte da verdade:
 * o que estava no navegador é mesclado à conta e apagado dali.
 */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<CartItem[]>([]);
  const [storageRead, setStorageRead] = useState(false);
  /** Conta cujo carrinho está na tela; `null` enquanto o carrinho é o do navegador. */
  const [accountId, setAccountId] = useState<string | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);
  const [notice, setNotice] = useState<CartNotice | null>(null);

  // Os refs acompanham o estado para as ações não dependerem de um render.
  const itemsRef = useRef<CartItem[]>([]);
  const accountRef = useRef<string | null>(null);
  const syncingRef = useRef<string | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingRef = useRef(0);
  const failedRef = useRef(false);

  const commit = useCallback((next: CartItem[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const showAccount = useCallback((id: string | null) => {
    accountRef.current = id;
    setAccountId(id);
  }, []);

  // Lê o localStorage só no cliente, após a montagem.
  useEffect(() => {
    commit(readStorage());
    setStorageRead(true);
  }, [commit]);

  useEffect(() => {
    if (!storageRead || accountId) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Armazenamento indisponível (modo privado, cota cheia): segue só em memória.
    }
  }, [items, storageRead, accountId]);

  /** Envia as mudanças em ordem; a tela só é substituída quando não há mais nada na fila. */
  const send = useCallback(
    (path: string, options?: Parameters<typeof authFetch>[1]) => {
      pendingRef.current += 1;
      queueRef.current = queueRef.current.then(async () => {
        let cart: ServerCart | null = null;
        try {
          cart = await requestCart(path, options);
        } catch {
          failedRef.current = true;
        }
        pendingRef.current -= 1;
        if (pendingRef.current > 0 || !accountRef.current) return;

        if (failedRef.current) {
          failedRef.current = false;
          setNotice({ message: CHANGED_MESSAGE, details: ["Uma alteração não foi salva."] });
          cart = await requestCart("/cart").catch(() => null);
        }
        if (!cart || !accountRef.current || pendingRef.current > 0) return;
        commit(fromServer(cart));
        if (cart.notices.length > 0) {
          setNotice({ message: CHANGED_MESSAGE, details: cart.notices });
        }
      });
    },
    [commit],
  );

  const sync = useCallback(
    async (id: string) => {
      let sent = "";
      let merged = false;
      const details: string[] = [];
      try {
        let cart: ServerCart;
        // Repete se algo for adicionado durante o envio; mesclar de novo não duplica.
        do {
          const local = readStorage();
          sent = JSON.stringify(local);
          cart = local.length
            ? await requestCart("/cart/merge", {
                method: "POST",
                body: {
                  items: local.map(({ productSizeId, quantity }) => ({ productSizeId, quantity })),
                },
              })
            : await requestCart("/cart");
          if (syncingRef.current !== id) return;
          merged ||= details.length === 0 && Boolean(cart.hadItems);
          details.push(...cart.notices);
        } while (JSON.stringify(readStorage()) !== sent);

        showAccount(id);
        clearStorage();
        commit(fromServer(cart));
        if (merged) setNotice({ message: MERGED_MESSAGE, details });
        else if (details.length > 0) setNotice({ message: CHANGED_MESSAGE, details });
      } catch {
        // O navegador mantém os itens; a mesclagem é tentada no próximo acesso.
        if (syncingRef.current !== id) return;
        setSyncFailed(true);
        setNotice({ message: SYNC_ERROR, details: [] });
      }
    },
    [commit, showAccount],
  );

  useEffect(() => {
    if (!storageRead || loading) return;
    if (userId) {
      if (syncingRef.current === userId) return;
      syncingRef.current = userId;
      void sync(userId);
      return;
    }
    // Saiu da conta: o carrinho dela deixa o aparelho e continua salvo no banco.
    syncingRef.current = null;
    setSyncFailed(false);
    if (accountRef.current) {
      showAccount(null);
      commit([]);
      setNotice(null);
    }
  }, [storageRead, loading, userId, sync, commit, showAccount]);

  const saveItem = useCallback(
    (item: CartItem) => {
      if (!accountRef.current) return;
      send(`/cart/items/${item.productSizeId}`, {
        method: "PUT",
        body: { quantity: item.quantity },
      });
    },
    [send],
  );

  const addItem = useCallback(
    (input: AddItemInput) => {
      const { quantity = 1, ...rest } = input;
      if (rest.stockQuantity < 1) return;
      const key = rest.productSizeId;
      const current = itemsRef.current;
      const existing = current.find((item) => item.key === key);
      const next: CartItem = {
        ...rest,
        key,
        quantity: clampQuantity((existing?.quantity ?? 0) + quantity, rest.stockQuantity),
      };
      commit(
        existing ? current.map((item) => (item.key === key ? next : item)) : [...current, next],
      );
      saveItem(next);
    },
    [commit, saveItem],
  );

  const updateQuantity = useCallback(
    (key: string, quantity: number) => {
      const found = itemsRef.current.find((item) => item.key === key);
      if (!found) return;
      const next = { ...found, quantity: clampQuantity(quantity, found.stockQuantity) };
      commit(itemsRef.current.map((item) => (item.key === key ? next : item)));
      saveItem(next);
    },
    [commit, saveItem],
  );

  const removeItem = useCallback(
    (key: string) => {
      commit(itemsRef.current.filter((item) => item.key !== key));
      if (accountRef.current) send(`/cart/items/${key}`, { method: "DELETE" });
    },
    [commit, send],
  );

  const clear = useCallback(() => {
    commit([]);
    setNotice(null);
    if (accountRef.current) send("/cart", { method: "DELETE" });
  }, [commit, send]);

  const refresh = useCallback(() => {
    if (accountId && pendingRef.current === 0) send("/cart");
  }, [accountId, send]);

  const dismissNotice = useCallback(() => setNotice(null), []);

  const hydrated = storageRead && !loading && (!userId || accountId === userId || syncFailed);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      hydrated,
      totalItems: items.reduce((sum, item) => sum + item.quantity, 0),
      totalPrice: items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0),
      addItem,
      updateQuantity,
      removeItem,
      clear,
      refresh,
      notice,
      dismissNotice,
    }),
    [items, hydrated, addItem, updateQuantity, removeItem, clear, refresh, notice, dismissNotice],
  );

  return <CartContext value={value}>{children}</CartContext>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart deve ser usado dentro de <CartProvider>.");
  return context;
}

export { MAX_QUANTITY };
