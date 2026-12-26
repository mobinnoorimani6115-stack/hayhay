import assert from "node:assert/strict";
import test from "node:test";
import { assertReceiptApprovable } from "../src/server/modules/payments/domain/approval";
import { ApplicationError } from "../src/server/shared/errors";

test("receipt approval requires a pending receipt and an exact server-side order amount", () => {
  assert.doesNotThrow(() =>
    assertReceiptApprovable(
      "PAYMENT_UNDER_REVIEW",
      "9000000000000000",
      "PENDING",
      "9000000000000000",
    ),
  );
  for (const [status, total, receipt, amount] of [
    ["AWAITING_PAYMENT", "1000", "PENDING", "1000"],
    ["PAID", "1000", "APPROVED", "1000"],
    ["PAYMENT_UNDER_REVIEW", "1000", "REJECTED", "1000"],
    ["PAYMENT_UNDER_REVIEW", "1000", "PENDING", "999"],
    ["PAYMENT_UNDER_REVIEW", "0", "PENDING", "0"],
    ["PAYMENT_UNDER_REVIEW", null, "PENDING", "1000"],
  ])
    assert.throws(
      () => assertReceiptApprovable(status!, total, receipt!, amount!),
      (error) => error instanceof ApplicationError,
    );
});
