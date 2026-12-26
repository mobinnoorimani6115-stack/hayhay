import assert from "node:assert/strict";
import test from "node:test";
import {
  filterProducts,
  relatedProducts,
  products,
  type CatalogProduct,
  type CatalogFilters,
} from "../src/features/catalog";
import { decodeCart } from "../src/features/cart";
import { getInformation, informationSlugs } from "../src/features/storefront";

const filters: CatalogFilters = {
  category: "all",
  query: "",
  diameter: "all",
  sort: "popular",
  inStock: false,
};

test("catalog filters require diameter and sellable stock on the same variant", () => {
  const product: CatalogProduct = {
    id: "pipe",
    slug: "pipe",
    name: "pipe",
    category: "pipe",
    description: "",
    kind: "pipe",
    art: "pipes",
    variants: [
      { id: "small", diameterMm: 90, stock: 100, priceToman: 10 },
      { id: "large", diameterMm: 110, stock: 9, priceToman: 20 },
    ],
  };
  assert.deepEqual(
    filterProducts([product], { ...filters, diameter: "110", inStock: true }),
    [],
  );
  assert.equal(
    filterProducts([product], { ...filters, diameter: "90", inStock: true })
      .length,
    1,
  );
});

test("catalog search normalizes Persian digits and sorting preserves fixture order", () => {
  const before = products.map((product) => product.id);
  const results = filterProducts(products, { ...filters, query: "۱۱۰" });
  assert.ok(results.length > 0);
  assert.ok(
    results.every((product) =>
      product.variants.some((v) => v.diameterMm === 110),
    ),
  );
  const prices = filterProducts(products, {
    ...filters,
    sort: "price-asc",
  }).map((product) => Math.min(...product.variants.map((v) => v.priceToman)));
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => a - b),
  );
  assert.deepEqual(
    products.map((product) => product.id),
    before,
  );
});

test("related products exclude the source and accessories and respect matching diameters", () => {
  for (const product of products) {
    const related = relatedProducts(products, product);
    assert.ok(related.length <= 4);
    for (const candidate of related) {
      assert.notEqual(candidate.id, product.id);
      assert.notEqual(candidate.kind, "accessory");
      assert.ok(
        candidate.variants.some((v) =>
          product.variants.some((p) => p.diameterMm === v.diameterMm),
        ),
      );
    }
  }
});

test("cart decoding keeps valid persisted lines and rejects corrupted, duplicate and unavailable entries", () => {
  const product = products.find((p) => p.kind === "pipe")!;
  const variant = product.variants.find((v) => v.stock >= 10)!;
  const valid = { variantId: variant.id, quantity: 10 };
  assert.deepEqual(
    decodeCart(
      JSON.stringify([
        null,
        { ...valid, quantity: 9 },
        { ...valid, quantity: "10" },
        { ...valid, quantity: variant.stock + 1 },
        { variantId: "missing", quantity: 10 },
        valid,
        { ...valid, quantity: 11 },
      ]),
    ),
    [valid],
  );
  for (const raw of ["not-json", "null", "{}", "[false,1,[]]"])
    assert.deepEqual(decodeCart(raw), []);
});

test("information lookup only accepts declared page slugs", () => {
  for (const slug of informationSlugs) assert.ok(getInformation(slug)?.title);
  for (const slug of ["missing", "constructor", "__proto__", "toString"])
    assert.equal(getInformation(slug), undefined);
});
