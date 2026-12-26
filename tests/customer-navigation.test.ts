import assert from "node:assert/strict";
import test from "node:test";
import { customerDestination, customerReturnPath } from "../src/features/auth";

test("registration opens the account and keeps a safe route for continuing checkout", () => {
  assert.equal(customerDestination(true, null), "/account");
  assert.equal(customerDestination(true, "/account"), "/account");
  assert.equal(
    customerDestination(true, "/checkout"),
    "/account?next=%2Fcheckout",
  );
  assert.equal(customerDestination(false, null), "/account");
  assert.equal(customerDestination(false, "/checkout"), "/checkout");
  assert.equal(customerDestination(false, "/orders"), "/orders");
});

test("customer navigation rejects external, repeated and unexpected destinations", () => {
  for (const value of [
    "https://example.com",
    "//example.com",
    "/admin",
    "/account?next=//example.com",
    "/%2Fexample.com",
    ["/checkout", "/orders"],
    undefined,
  ]) {
    assert.equal(customerReturnPath(value), null);
    assert.equal(customerDestination(true, value), "/account");
    assert.equal(customerDestination(false, value), "/account");
  }
});
