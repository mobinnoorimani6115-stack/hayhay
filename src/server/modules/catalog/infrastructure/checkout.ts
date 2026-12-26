import "server-only";
import { transactionDb } from "../../../shared/prisma-transaction";
import type { TransactionContext } from "../../../shared/transaction-context";
import { ApplicationError } from "../../../shared/errors";
export interface CatalogCartItem {
  sku: string;
  quantity: number;
}
export async function checkoutLines(
  ctx: TransactionContext,
  items: CatalogCartItem[],
) {
  const db = transactionDb(ctx);
  const ids = await db.productVariant.findMany({
    where: { sku: { in: items.map((i) => i.sku) } },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  if (ids.length !== items.length)
    throw new ApplicationError(
      "CONFLICT",
      "یک محصول در کاتالوگ واقعی موجود نیست؛ سبد را بازبینی کنید.",
    );
  for (const { id } of ids)
    await db.$queryRaw`SELECT id FROM ProductVariant WHERE id=${id} FOR UPDATE`;
  const rows = await db.productVariant.findMany({
    where: { id: { in: ids.map((i) => i.id) } },
    include: {
      product: {
        select: { name: true, type: true, isActive: true, isTest: true },
      },
    },
    orderBy: { id: "asc" },
  });
  return rows.map((row) => {
    if (!row.isActive || !row.product.isActive)
      throw new ApplicationError("CONFLICT", "یک محصول غیرفعال شده است.");
    return {
      variantId: row.id,
      sku: row.sku,
      productName: row.product.name,
      type: row.product.type,
      diameterMm: String(row.diameterMm),
      thicknessMm: row.thicknessMm?.toString() ?? null,
      quantity: items.find((i) => i.sku === row.sku)!.quantity,
      priceToman: row.priceToman,
      unit: row.unit,
      isTest: row.product.isTest,
    };
  });
}
