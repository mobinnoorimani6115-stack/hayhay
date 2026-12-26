import type { CartLine } from "../model/cart";

// Preserve the existing key so a refactor does not erase the user's demo cart.
const key = "naypolika:sample-cart:v1";
const event = "naypolika:cart";

export function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(event, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(event, callback);
  };
}

export function snapshot() {
  try {
    return localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
}

export function persist(items: CartLine[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new Event(event));
  } catch {
    return "ذخیره‌سازی مرورگر در دسترس نیست.";
  }
  return null;
}
