import { findVariant } from "@/features/catalog";
import { validateQuantity } from "./rules";

export interface CartLine {
  variantId: string;
  quantity: number;
}

export function decodeCart(value: string): CartLine[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed.filter((line): line is CartLine => {
      if (
        !line ||
        typeof line.variantId !== "string" ||
        seen.has(line.variantId)
      )
        return false;
      const found = findVariant(line.variantId);
      if (
        !found ||
        validateQuantity(found.product.kind, line.quantity, found.variant.stock)
      )
        return false;
      seen.add(line.variantId);
      return true;
    });
  } catch {
    return [];
  }
}
