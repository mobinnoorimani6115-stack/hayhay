"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { findVariant } from "@/features/catalog";
import { validateQuantity } from "../model/rules";
import { decodeCart, type CartLine } from "../model/cart";
import {
  subscribe,
  snapshot,
  persist,
} from "../infrastructure/browser-storage";
import { CartNotification } from "./cart-notification";

interface CartState {
  items: CartLine[];
  add: (id: string, quantity: number) => string | null;
  update: (id: string, quantity: number) => string | null;
  remove: (id: string) => void;
  clear: () => void;
}
const CartContext = createContext<CartState | null>(null);
export function CartProvider({ children }: { children: ReactNode }) {
  const [notification, setNotification] = useState<{
    productName: string;
  } | null>(null);
  const dismissNotification = useCallback(() => setNotification(null), []);
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  const items = useMemo(() => decodeCart(raw), [raw]);
  const change = useCallback(
    (variantId: string, quantity: number, additive: boolean) => {
      const found = findVariant(variantId);
      if (!found) return "محصول پیدا نشد.";
      const current = decodeCart(snapshot());
      const previous = current.find((line) => line.variantId === variantId);
      const nextQuantity =
        quantity + (additive ? (previous?.quantity ?? 0) : 0);
      const error = validateQuantity(
        found.product.kind,
        nextQuantity,
        found.variant.stock,
      );
      if (error) return error;
      const storageError = persist([
        ...current.filter((line) => line.variantId !== variantId),
        { variantId, quantity: nextQuantity },
      ]);
      if (!storageError && additive)
        setNotification({ productName: found.product.name });
      return storageError;
    },
    [],
  );
  return (
    <CartContext.Provider
      value={{
        items,
        clear: () => {
          persist([]);
        },
        add: (id, q) => change(id, q, true),
        update: (id, q) => change(id, q, false),
        remove: (id) => {
          persist(
            decodeCart(snapshot()).filter((line) => line.variantId !== id),
          );
        },
      }}
    >
      {children}
      <CartNotification
        notification={notification}
        onDismiss={dismissNotification}
      />
    </CartContext.Provider>
  );
}
export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("CartProvider is required.");
  return cart;
}
