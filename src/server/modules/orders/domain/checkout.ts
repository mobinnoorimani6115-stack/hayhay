import { z } from "zod";
import { ApplicationError } from "../../../shared/errors";
import type { CheckoutLine } from "../contracts";
const digits = (s: string) =>
  s.replace(/[۰-۹٠-٩]/g, (d) =>
    String(d.charCodeAt(0) - (d <= "٩" ? 1632 : 1776)),
  );
const text = (max: number) => z.string().trim().min(2).max(max);
export const addressInput = z.strictObject({
  recipient: text(100),
  phone: z
    .string()
    .transform(digits)
    .pipe(z.string().regex(/^09\d{9}$/)),
  province: text(80),
  city: text(80),
  street: text(500),
  postalCode: z
    .string()
    .transform(digits)
    .pipe(z.string().regex(/^\d{10}$/)),
});
export const itemsInput = z
  .array(
    z.strictObject({
      sku: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9_-]{2,64}$/),
      quantity: z.number().int().min(1).max(1_000_000),
    }),
  )
  .min(1)
  .max(50)
  .superRefine((items, ctx) => {
    if (new Set(items.map((i) => i.sku)).size !== items.length)
      ctx.addIssue({ code: "custom", message: "مدل تکراری مجاز نیست." });
  })
  .transform((items) => items.sort((a, b) => a.sku.localeCompare(b.sku)));
export const moneyInput = z
  .string()
  .regex(/^\d{1,16}$/)
  .transform((s) => BigInt(s))
  .refine((n) => n <= 9_000_000_000_000_000n);
export const orderInput = z.strictObject({
  items: itemsInput,
  address: addressInput,
  expectedSubtotalToman: moneyInput,
});
export const quoteInput = z.strictObject({
  shippingToman: moneyInput,
  version: z.number().int().nonnegative(),
});
export const confirmationInput = z.strictObject({
  version: z.number().int().positive(),
});
export const cancelInput = z.strictObject({ reason: text(500) });
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "اطلاعات سفارش، آدرس یا مبلغ معتبر نیست.",
    );
  return parsed.data;
}
export function subtotal(lines: readonly CheckoutLine[]): bigint {
  let total = 0n;
  for (const line of lines) {
    if (
      !Number.isSafeInteger(line.quantity) ||
      line.quantity < (line.type === "PIPE" ? 10 : 1)
    )
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "حداقل خرید هر مدل لوله ۱۰ شاخه و سایر محصولات یک عدد است.",
      );
    if (line.priceToman < 0n)
      throw new ApplicationError("DATA_INTEGRITY_ERROR", "قیمت معتبر نیست.");
    total += line.priceToman * BigInt(line.quantity);
  }
  if (total <= 0n || total > 9_000_000_000_000_000n)
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "مبلغ سفارش خارج از محدوده است.",
    );
  return total;
}
export function assertDeadline(expiresAt: string | null, now: Date) {
  if (!expiresAt || new Date(expiresAt) <= now)
    throw new ApplicationError(
      "CONFLICT",
      "مهلت سفارش تمام شده است؛ سفارش تازه ثبت کنید.",
    );
}
