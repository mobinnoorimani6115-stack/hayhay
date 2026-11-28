import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { CatalogRepository } from "../application/repository";
import type { ProductRecord } from "../domain/product";
import { MAX_PUBLIC_VARIANTS } from "../contracts";

const productSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  type: true,
  images: true,
  updatedAt: true,
  category: { select: { slug: true, name: true } },
  variants: {
    take: MAX_PUBLIC_VARIANTS + 1,
    where: { isActive: true },
    orderBy: { id: "asc" },
    select: {
      id: true,
      sku: true,
      diameterMm: true,
      thicknessMm: true,
      lengthMm: true,
      unit: true,
      priceToman: true,
      inventory: { select: { onHand: true, reserved: true } },
    },
  },
} satisfies Prisma.ProductSelect;

type SelectedProduct = Prisma.ProductGetPayload<{
  select: typeof productSelect;
}>;
function toRecord(row: SelectedProduct): ProductRecord {
  return {
    ...row,
    variants: row.variants.map((variant) => ({
      ...variant,
      diameterMm: variant.diameterMm.toString(),
      thicknessMm: variant.thicknessMm?.toString() ?? null,
    })),
  };
}

export function createPrismaCatalogRepository(
  provideDb: () => PrismaClient | Prisma.TransactionClient,
): CatalogRepository {
  const visible: Prisma.ProductWhereInput = {
    isActive: true,
    variants: { some: { isActive: true } },
  };
  return {
    async list(query) {
      const db = provideDb();
      const where: Prisma.ProductWhereInput = {
        ...visible,
        ...(query.cursor ? { id: { gt: query.cursor } } : {}),
        ...(query.type ? { type: query.type } : {}),
        ...(query.category ? { category: { slug: query.category } } : {}),
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q } },
                { description: { contains: query.q } },
                {
                  variants: {
                    some: { isActive: true, sku: { contains: query.q } },
                  },
                },
              ],
            }
          : {}),
      };
      if (query.inStock !== undefined) {
        const available: Prisma.ProductVariantWhereInput = {
          isActive: true,
          inventory: { is: { onHand: { gt: db.inventory.fields.reserved } } },
        };
        where.variants = query.inStock
          ? { some: available }
          : { some: { isActive: true }, none: available };
      }
      const products = await db.product.findMany({
        where,
        select: productSelect,
        orderBy: { id: "asc" },
        take: query.limit + 1,
      });
      return products.map(toRecord);
    },
    async findBySlug(slug) {
      const db = provideDb();
      const row = await db.product.findFirst({
        where: { ...visible, slug },
        select: productSelect,
      });
      return row ? toRecord(row) : null;
    },
  };
}
