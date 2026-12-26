import assert from "node:assert/strict";
import test from "node:test";
import { isDatabaseUnavailable } from "../src/server/shared/database-errors";
import { apiResponse } from "../src/server/shared/http";

test("only structured connection failures are treated as unavailable", () => {
  for (const code of ["P1001", "P1002", "P1017", "P2024", "P2037"])
    assert.equal(isDatabaseUnavailable({ code }), true);
  for (const code of [45028, 45012, 1040])
    assert.equal(
      isDatabaseUnavailable({
        code: "P2010",
        meta: { driverAdapterError: { cause: { kind: "mysql", code } } },
      }),
      true,
    );
  for (const failure of [
    undefined,
    new Error("ECONNREFUSED mysql://private:password@localhost/db"),
    { code: "P2002" },
    { meta: { driverAdapterError: { cause: { kind: "mysql", code: 1062 } } } },
    { code: "P2010" },
  ])
    assert.equal(isDatabaseUnavailable(failure), false);
});

test("database outage returns a private, uncached 503 without leaking driver details", async () => {
  const messages: string[] = [];
  const log = console.error;
  console.error = (message: string) => messages.push(message);
  try {
    const response = await apiResponse(async () => {
      throw Object.assign(new Error("mysql://private:password@localhost/db"), {
        code: "P2010",
        meta: {
          driverAdapterError: {
            cause: { kind: "mysql", code: 45028, message: "private SQL" },
          },
        },
      });
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(body.error.code, "SERVICE_UNAVAILABLE");
    assert.equal(body.error.requestId, response.headers.get("x-request-id"));
    assert.equal(JSON.parse(messages[0]).code, "SERVICE_UNAVAILABLE");
    assert.doesNotMatch(
      JSON.stringify({ body, messages }),
      /private|password|mysql:\/\//,
    );
  } finally {
    console.error = log;
  }
});
