import assert from "node:assert/strict";
import test from "node:test";
import {
  parse,
  orderInput,
  subtotal,
  assertDeadline,
} from "../src/server/modules/orders/domain/checkout";
import type { CheckoutLine } from "../src/server/modules/orders/contracts";
const address = {
  recipient: "Test recipient",
  phone: "۰۹۰۰۰۰۰۰۰۰۱",
  province: "Test province",
  city: "Test city",
  street: "Test street",
  postalCode: "۱۲۳۴۵۶۷۸۹۰",
};
const line: CheckoutLine = {
  variantId: "test",
  sku: "SKU-TEST",
  productName: "Test",
  type: "PIPE",
  diameterMm: "110",
  thicknessMm: null,
  quantity: 10,
  unit: "pipe",
  priceToman: 100n,
  isTest: true,
};
test("checkout validates address, rejects extra authority and normalizes phone and postal digits", () => {
  const input = {
    items: [{ sku: "sku-test", quantity: 10 }],
    address,
    expectedSubtotalToman: "1000",
  };
  assert.equal(parse(orderInput, input).address.phone, "09000000001");
  assert.equal(parse(orderInput, input).address.postalCode, "1234567890");
  for (const payload of [
    { ...input, userId: "other" },
    { ...input, items: [...input.items, ...input.items] },
    { ...input, address: { ...address, postalCode: "123" } },
  ])
    assert.throws(() => parse(orderInput, payload));
});
test("server subtotal enforces per-model minimums and bounded exact integer money", () => {
  assert.equal(subtotal([line]), 1000n);
  assert.throws(() => subtotal([{ ...line, quantity: 9 }]));
  assert.equal(subtotal([{ ...line, type: "FITTING", quantity: 1 }]), 100n);
  assert.throws(() =>
    subtotal([{ ...line, priceToman: 9_000_000_000_000_000n }]),
  );
  assert.throws(() => subtotal([{ ...line, quantity: 1.5 }]));
});
test("checkout deadlines reject missing, expired and boundary-time reservations", () => {
  const now = new Date("2026-12-05T10:00:00Z");
  for (const deadline of [null, now.toISOString(), "2026-12-04T10:00:00Z"])
    assert.throws(() => assertDeadline(deadline, now));
  assert.doesNotThrow(() => assertDeadline("2026-12-06T10:00:00Z", now));
});
