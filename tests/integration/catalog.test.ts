import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { getDb } from "../../src/server/db";
import { createCatalog } from "../../src/server/modules/catalog/application/catalog";
import { createPrismaCatalogRepository } from "../../src/server/modules/catalog/infrastructure/prisma-catalog";
import { GET as listGET } from "../../src/app/api/products/route";
import { GET as detailGET } from "../../src/app/api/products/[slug]/route";

const db = getDb();
after(() => db.$disconnect());

test("real catalog repository applies availability, visibility, search and cursor filters with exact DTOs", async () => {
  const rollback = new Error("Rollback catalog fixtures");
  const categorySlug = randomUUID();
  await assert.rejects(
    db.$transaction(
      async (tx) => {
        const category = await tx.category.create({
          data: { name: "آزمون کاتالوگ", slug: categorySlug },
        });
        async function makeProduct(
          name: string,
          onHand: number,
          reserved: number,
          active = true,
        ) {
          return tx.product.create({
            data: {
              name,
              slug: randomUUID(),
              type: "PIPE",
              description: "integration product",
              isActive: active,
              categoryId: category.id,
              images: ["/integration.webp"],
              variants: {
                create: {
                  sku: randomUUID(),
                  diameterMm: "110.25",
                  unit: "شاخه",
                  priceToman: 9_007_199_254_740_993n,
                  inventory: { create: { onHand, reserved } },
                },
              },
            },
          });
        }
        const available = await makeProduct("Visible 110", 20, 10);
        const reserved = await makeProduct("Reserved", 5, 5);
        const belowMinimum = await makeProduct("Below minimum", 1, 0);
        const hidden = await makeProduct("Hidden product", 50, 0, false);
        const inactiveOnly = await tx.product.create({
          data: {
            name: "No active variants",
            slug: randomUUID(),
            type: "PIPE",
            description: "hidden",
            categoryId: category.id,
            variants: {
              create: {
                sku: randomUUID(),
                diameterMm: 110,
                unit: "شاخه",
                priceToman: 1n,
                isActive: false,
                inventory: { create: { onHand: 100 } },
              },
            },
          },
        });
        const hiddenSku = randomUUID();
        await tx.productVariant.create({
          data: {
            productId: reserved.id,
            sku: hiddenSku,
            diameterMm: 160,
            unit: "شاخه",
            priceToman: 1n,
            isActive: false,
            inventory: { create: { onHand: 100 } },
          },
        });
        const catalog = createCatalog(createPrismaCatalogRepository(() => tx));
        const query = (extra = "") =>
          new URLSearchParams(`category=${categorySlug}${extra}`);
        const all = await catalog.list(query());
        assert.equal(all.items.length, 3);
        assert.equal(all.nextCursor, null);
        assert.deepEqual(
          (await catalog.list(query("&inStock=false"))).items.map((p) => p.id),
          [reserved.id],
        );
        const inStock = await catalog.list(query("&inStock=true"));
        assert.deepEqual(
          inStock.items.map((p) => p.id).sort(),
          [available.id, belowMinimum.id].sort(),
        );
        assert.equal(
          inStock.items.find((p) => p.id === belowMinimum.id)!.variants[0]
            .canPurchase,
          false,
        );
        assert.equal(
          (await catalog.list(query("&type=FITTING"))).items.length,
          0,
        );
        assert.deepEqual(
          (await catalog.list(query("&q=۱۱۰"))).items.map((p) => p.id),
          [available.id],
        );
        assert.equal(
          (await catalog.list(query(`&q=${hiddenSku}`))).items.length,
          0,
        );
        const ids: string[] = [];
        let cursor: string | null = null;
        do {
          const page = await catalog.list(
            query(`&limit=1${cursor ? `&cursor=${cursor}` : ""}`),
          );
          ids.push(...page.items.map((p) => p.id));
          cursor = page.nextCursor;
          assert.ok(ids.length <= 3, "pagination must terminate");
        } while (cursor);
        assert.deepEqual(
          ids,
          [available.id, reserved.id, belowMinimum.id].sort(),
        );
        const detail = await catalog.findBySlug(available.slug);
        assert.equal(detail.variants[0].priceToman, "9007199254740993");
        assert.equal(detail.variants[0].diameterMm, "110.25");
        assert.equal(detail.variants[0].availableQuantity, 10);
        assert.doesNotMatch(
          JSON.stringify(detail),
          /reserved|onHand|passwordHash|isActive/,
        );
        await assert.rejects(catalog.findBySlug(hidden.slug));
        await assert.rejects(catalog.findBySlug(inactiveOnly.slug));
        throw rollback;
      },
      { timeout: 30_000 },
    ),
    (error) => error === rollback,
  );
  assert.equal(await db.category.count({ where: { slug: categorySlug } }), 0);
});

test("HTTP handlers return real empty data, validated input and a safe missing-product response", async () => {
  const empty = await listGET(
    new Request(`http://localhost/api/products?category=${randomUUID()}`),
  );
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), {
    data: { items: [], nextCursor: null },
  });
  assert.equal(empty.headers.get("cache-control"), "no-store");
  assert.ok(empty.headers.get("x-request-id"));
  const invalid = await listGET(
    new Request("http://localhost/api/products?limit=999"),
  );
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error.code, "VALIDATION_ERROR");
  const missing = await detailGET(
    new Request("http://localhost/api/products/missing"),
    { params: Promise.resolve({ slug: randomUUID() }) },
  );
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, "NOT_FOUND");
});
