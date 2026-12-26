import { normalizeDigits } from "@/lib/format";
import type { CatalogProduct } from "./types";

export interface CatalogFilters {
  category: string;
  query: string;
  diameter: string;
  sort: string;
  inStock: boolean;
}

export function filterProducts(
  products: readonly CatalogProduct[],
  { category, query, diameter, sort, inStock }: CatalogFilters,
): CatalogProduct[] {
  const normalized = normalizeDigits(query.trim()).toLowerCase();
  return products
    .filter((product) => {
      const matchingVariants = product.variants.filter(
        (variant) =>
          (diameter === "all" || variant.diameterMm === Number(diameter)) &&
          (!inStock || variant.stock >= (product.kind === "pipe" ? 10 : 1)),
      );
      return (
        (category === "all" || product.kind === category) &&
        matchingVariants.length > 0 &&
        (!normalized ||
          normalizeDigits(
            `${product.name} ${product.category} ${product.variants.map((v) => v.diameterMm).join(" ")}`,
          )
            .toLowerCase()
            .includes(normalized))
      );
    })
    .sort((a, b) => {
      const aPrice = Math.min(...a.variants.map((v) => v.priceToman));
      const bPrice = Math.min(...b.variants.map((v) => v.priceToman));
      return sort === "price-asc"
        ? aPrice - bPrice
        : sort === "price-desc"
          ? bPrice - aPrice
          : sort === "newest"
            ? Number(!!b.isNew) - Number(!!a.isNew)
            : 0;
    });
}

export function relatedProducts(
  products: readonly CatalogProduct[],
  product: CatalogProduct,
): CatalogProduct[] {
  const diameters = product.variants.map((variant) => variant.diameterMm);
  return products
    .filter(
      (candidate) =>
        candidate.id !== product.id &&
        candidate.kind !== "accessory" &&
        candidate.variants.some((variant) =>
          diameters.includes(variant.diameterMm),
        ),
    )
    .slice(0, 4);
}
