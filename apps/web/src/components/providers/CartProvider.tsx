"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { CartItem } from "@/types/cart";
import { PRODUCT_SIZE_TYPES, type ProductSizeType } from "@/types/product";

const STORAGE_KEY = "@dea:cart";
const MAX_QUANTITY = 99;
const VALID_SIZES = new Set<string>(PRODUCT_SIZE_TYPES);

type AddItemInput = Omit<CartItem, "key" | "quantity"> & { quantity?: number };

interface CartContextValue {
  items: CartItem[];
  /** `false` até o carrinho ser lido do localStorage (evita hydration mismatch). */
  hydrated: boolean;
  totalItems: number;
  /** Soma dos itens em centavos. */
  totalPrice: number;
  addItem: (item: AddItemInput) => void;
  updateQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clear: () => void;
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

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Lê o localStorage só no cliente, após a montagem.
  useEffect(() => {
    setItems(readStorage());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Armazenamento indisponível (modo privado, cota cheia): segue só em memória.
    }
  }, [items, hydrated]);

  const addItem = useCallback((input: AddItemInput) => {
    const { quantity = 1, ...rest } = input;
    if (rest.stockQuantity < 1) return;
    const key = rest.productSizeId;
    setItems((current) => {
      const existing = current.find((item) => item.key === key);
      if (existing) {
        return current.map((item) =>
          item.key === key
            ? {
                ...rest,
                key,
                quantity: clampQuantity(item.quantity + quantity, rest.stockQuantity),
              }
            : item,
        );
      }
      return [...current, { ...rest, key, quantity: clampQuantity(quantity, rest.stockQuantity) }];
    });
  }, []);

  const updateQuantity = useCallback((key: string, quantity: number) => {
    setItems((current) =>
      current.map((item) =>
        item.key === key
          ? { ...item, quantity: clampQuantity(quantity, item.stockQuantity) }
          : item,
      ),
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((current) => current.filter((item) => item.key !== key));
  }, []);

  const clear = useCallback(() => setItems([]), []);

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
    }),
    [items, hydrated, addItem, updateQuantity, removeItem, clear],
  );

  return <CartContext value={value}>{children}</CartContext>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart deve ser usado dentro de <CartProvider>.");
  return context;
}

export { MAX_QUANTITY };
