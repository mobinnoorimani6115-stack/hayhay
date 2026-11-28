export type ProductType = "PIPE" | "FITTING" | "ACCESSORY";
export const MAX_PUBLIC_VARIANTS = 100;

export interface CatalogQuery {
  q?: string;
  type?: ProductType;
  category?: string;
  inStock?: boolean;
  cursor?: string;
  limit: number;
}

export interface ProductDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  type: ProductType;
  category: { slug: string; name: string };
  images: string[];
  updatedAt: string;
  hasMoreVariants: boolean;
  variants: {
    id: string;
    sku: string;
    diameterMm: string;
    thicknessMm: string | null;
    lengthMm: number | null;
    unit: string;
    priceToman: string;
    availableQuantity: number;
    minimumQuantity: number;
    canPurchase: boolean;
  }[];
}

export interface CatalogPage {
  items: ProductDTO[];
  nextCursor: string | null;
}
