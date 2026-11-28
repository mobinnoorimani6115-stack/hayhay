import assert from "node:assert/strict";
import test from "node:test";
import { createCatalog } from "../src/server/modules/catalog/application/catalog";
import { parseCatalogQuery } from "../src/server/modules/catalog/application/query";
import {
  toProductDTO,
  type ProductRecord,
} from "../src/server/modules/catalog/domain/product";
import { ApplicationError } from "../src/server/shared/errors";
import { apiResponse } from "../src/server/shared/http";

function product(id = "00000000-0000-4000-8000-000000000001"): ProductRecord {
  return {
    id,
    slug: "pipe",
    name: "لوله",
    description: "نمونهٔ تست",
    type: "PIPE",
    category: { slug: "pipes", name: "لوله‌ها" },
    images: ["/pipe.webp"],
    updatedAt: new Date("2026-11-28T10:00:00.123Z"),
    variants: [
      {
        id: "v1",
        sku: "pipe-110",
        diameterMm: "110.25",
        thicknessMm: null,
        lengthMm: 6000,
        unit: "شاخه",
        priceToman: 9_007_199_254_740_993n,
        inventory: { onHand: 15, reserved: 7 },
      },
    ],
  };
}

test("catalog bounds input and rejects duplicate, unknown and dangerous parameter names", () => {
  assert.equal(parseCatalogQuery(new URLSearchParams()).limit, 20);
  assert.deepEqual(
    parseCatalogQuery(
      new URLSearchParams("q=۱۱۰&type=PIPE&inStock=false&limit=50"),
    ).q,
    "110",
  );
  for (const input of [
    "limit=0",
    "limit=51",
    "limit=-1",
    "limit=1.5",
    "limit=1&limit=2",
    "cursor=bad",
    "type=OTHER",
    "inStock=1",
    "secret=x",
    "__proto__=x",
    "q=" + "a".repeat(101),
  ]) {
    assert.throws(
      () => parseCatalogQuery(new URLSearchParams(input)),
      (error) =>
        error instanceof ApplicationError && error.code === "VALIDATION_ERROR",
    );
  }
});

test("public DTO preserves precise money, computes sellable quantity and never exposes stock internals", () => {
  const dto = toProductDTO(product());
  assert.equal(dto.variants[0].priceToman, "9007199254740993");
  assert.equal(dto.variants[0].diameterMm, "110.25");
  assert.equal(dto.variants[0].availableQuantity, 8);
  assert.equal(dto.variants[0].minimumQuantity, 10);
  assert.equal(dto.variants[0].canPurchase, false);
  assert.equal(dto.updatedAt, "2026-11-28T10:00:00.123Z");
  assert.doesNotMatch(JSON.stringify(dto), /reserved|onHand|inventory/);
  const record = product();
  record.variants[0].inventory = null;
  assert.equal(toProductDTO(record).variants[0].availableQuantity, 0);
  record.type = "FITTING";
  record.variants[0].inventory = { onHand: 1, reserved: 0 };
  assert.equal(toProductDTO(record).variants[0].canPurchase, true);
});

test("corrupt records fail explicitly instead of being replaced with demo data", () => {
  const record = product();
  record.images = { invalid: true };
  assert.throws(
    () => toProductDTO(record),
    (error) =>
      error instanceof ApplicationError &&
      error.code === "DATA_INTEGRITY_ERROR",
  );
  record.images = [];
  record.variants[0].inventory = { onHand: 1, reserved: 2 };
  assert.throws(() => toProductDTO(record));
});

test("public variant payload is bounded and explicitly reports omitted variants", () => {
  const record = product();
  record.variants = Array.from({ length: 101 }, (_, index) => ({
    ...record.variants[0],
    id: `v${index}`,
  }));
  const dto = toProductDTO(record);
  assert.equal(dto.variants.length, 100);
  assert.equal(dto.hasMoreVariants, true);
  assert.equal(toProductDTO(product()).hasMoreVariants, false);
});

test("use case validates before calling persistence and uses a lookahead cursor without leaking the extra row", async () => {
  const rows = [product(), product("00000000-0000-4000-8000-000000000002")];
  let calls = 0;
  const catalog = createCatalog({
    list: async () => {
      calls++;
      return rows;
    },
    findBySlug: async () => null,
  });
  await assert.rejects(catalog.list(new URLSearchParams("limit=999")));
  assert.equal(calls, 0);
  const result = await catalog.list(new URLSearchParams("limit=1"));
  assert.equal(result.items.length, 1);
  assert.equal(result.nextCursor, rows[0].id);
  await assert.rejects(
    catalog.findBySlug("missing"),
    (error) => error instanceof ApplicationError && error.code === "NOT_FOUND",
  );
  const down = createCatalog({
    list: async () => {
      throw new Error("db unavailable");
    },
    findBySlug: async () => null,
  });
  await assert.rejects(down.list(new URLSearchParams()), /db unavailable/);
});

test("HTTP errors have stable codes and correlation IDs without leaking driver errors", async () => {
  const invalid = await apiResponse(async () => {
    throw new ApplicationError("VALIDATION_ERROR", "ورودی نامعتبر");
  });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error.code, "VALIDATION_ERROR");
  assert.equal(invalid.headers.get("cache-control"), "no-store");
  const messages: string[] = [];
  const log = console.error;
  console.error = (message: string) => {
    messages.push(message);
  };
  try {
    const failure = await apiResponse(async () => {
      throw new Error("mysql://user:private-password@host/database");
    });
    assert.equal(failure.status, 500);
    const body = await failure.json();
    assert.equal(body.error.requestId, failure.headers.get("x-request-id"));
    assert.match(body.error.requestId, /^[\da-f-]{36}$/);
    assert.doesNotMatch(
      JSON.stringify({ body, messages }),
      /private-password|mysql:\/\//,
    );
  } finally {
    console.error = log;
  }
});
