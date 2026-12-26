import "dotenv/config";
import { createHash } from "node:crypto";
import { getDb } from "../src/server/db";
import { products } from "../src/features/catalog";
const db = getDb();
function uuid(key: string) {
  const b = createHash("sha256")
    .update("naypolika-demo:" + key)
    .digest()
    .subarray(0, 16);
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const s = b.toString("hex");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
async function main() {
  await db.$transaction(async (tx) => {
    for (const product of products) {
      const category = await tx.category.upsert({
        where: { slug: product.kind },
        create: {
          id: uuid(product.kind),
          slug: product.kind,
          name: product.category,
        },
        update: {},
      });
      const row = await tx.product.upsert({
        where: { slug: product.slug },
        update: {},
        create: {
          id: uuid(product.id),
          slug: product.slug,
          name: product.name,
          description: product.description,
          categoryId: category.id,
          type: product.kind.toUpperCase() as "PIPE" | "FITTING" | "ACCESSORY",
          isTest: true,
        },
      });
      if (!row.isTest)
        throw new Error(
          "A real product already owns this slug; import stopped.",
        );
      for (const variant of product.variants) {
        const record = await tx.productVariant.upsert({
          where: { sku: `NP-${variant.id.toUpperCase()}` },
          update: {},
          create: {
            id: uuid(variant.id),
            productId: row.id,
            sku: `NP-${variant.id.toUpperCase()}`,
            diameterMm: variant.diameterMm,
            thicknessMm: variant.thicknessMm,
            lengthMm: product.kind === "pipe" ? 6000 : null,
            unit: product.kind === "pipe" ? "شاخه" : "عدد",
            priceToman: BigInt(variant.priceToman),
          },
        });
        if (record.productId !== row.id)
          throw new Error("SKU conflict; import stopped.");
        await tx.inventory.upsert({
          where: { variantId: record.id },
          create: { variantId: record.id, onHand: variant.stock },
          update: {},
        });
      }
    }
  });
  console.log(
    "Demo catalog imported. Existing prices and stock were preserved. All imported products are marked test-only.",
  );
}
main()
  .catch(() => {
    console.error(
      "Demo catalog import failed; no partial import was committed.",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
