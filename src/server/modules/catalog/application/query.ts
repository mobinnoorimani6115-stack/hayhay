import { z } from "zod";
import type { CatalogQuery } from "../contracts";
import { ApplicationError } from "../../../shared/errors";

const slug = z
  .string()
  .trim()
  .min(1)
  .max(191)
  .regex(/^[\p{L}\p{N}_-]+$/u);
const querySchema = z.strictObject({
  q: z.string().trim().max(100).optional(),
  type: z.enum(["PIPE", "FITTING", "ACCESSORY"]).optional(),
  category: slug.optional(),
  inStock: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  cursor: z
    .uuid()
    .transform((value) => value.toLowerCase())
    .optional(),
  limit: z
    .string()
    .regex(/^\d{1,2}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(50))
    .default(20),
});

export function parseCatalogQuery(input: URLSearchParams): CatalogQuery {
  const values: Record<string, string> = Object.create(null);
  for (const [key, value] of input) {
    if (Object.hasOwn(values, key))
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "پارامتر تکراری مجاز نیست.",
      );
    values[key] = value;
  }
  const parsed = querySchema.safeParse(values);
  if (!parsed.success)
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "پارامترهای جستجو معتبر نیستند.",
    );
  const q = parsed.data.q?.replace(/[۰-۹٠-٩]/g, (digit) =>
    String(digit.charCodeAt(0) - (digit <= "٩" ? 1632 : 1776)),
  );
  return { ...parsed.data, q: q || undefined };
}

export function parseProductSlug(input: unknown): string {
  const parsed = slug.safeParse(input);
  if (!parsed.success)
    throw new ApplicationError("VALIDATION_ERROR", "شناسهٔ محصول معتبر نیست.");
  return parsed.data;
}
