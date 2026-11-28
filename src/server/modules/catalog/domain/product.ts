import type { ProductDTO, ProductType } from "../contracts";
import { MAX_PUBLIC_VARIANTS } from "../contracts";
import { ApplicationError } from "../../../shared/errors";

export interface ProductRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  type: ProductType;
  category: { slug: string; name: string };
  images: unknown;
  updatedAt: Date;
  variants: {
    id: string;
    sku: string;
    diameterMm: string;
    thicknessMm: string | null;
    lengthMm: number | null;
    unit: string;
    priceToman: bigint;
    inventory: { onHand: number; reserved: number } | null;
  }[];
}

export function toProductDTO(product: ProductRecord): ProductDTO {
  if (
    !Array.isArray(product.images) ||
    !product.images.every((value) => typeof value === "string")
  ) {
    throw new ApplicationError(
      "DATA_INTEGRITY_ERROR",
      "Invalid product images.",
    );
  }
  const minimumQuantity = product.type === "PIPE" ? 10 : 1;
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    type: product.type,
    category: { ...product.category },
    images: [...product.images],
    updatedAt: product.updatedAt.toISOString(),
    hasMoreVariants: product.variants.length > MAX_PUBLIC_VARIANTS,
    variants: product.variants.slice(0, MAX_PUBLIC_VARIANTS).map((variant) => {
      const onHand = variant.inventory?.onHand ?? 0;
      const reserved = variant.inventory?.reserved ?? 0;
      if (
        !Number.isSafeInteger(onHand) ||
        !Number.isSafeInteger(reserved) ||
        reserved < 0 ||
        onHand < reserved ||
        variant.priceToman < 0n
      ) {
        throw new ApplicationError(
          "DATA_INTEGRITY_ERROR",
          "Invalid inventory or price.",
        );
      }
      const availableQuantity = onHand - reserved;
      return {
        id: variant.id,
        sku: variant.sku,
        diameterMm: variant.diameterMm,
        thicknessMm: variant.thicknessMm,
        lengthMm: variant.lengthMm,
        unit: variant.unit,
        priceToman: variant.priceToman.toString(),
        availableQuantity,
        minimumQuantity,
        canPurchase: availableQuantity >= minimumQuantity,
      };
    }),
  };
}
