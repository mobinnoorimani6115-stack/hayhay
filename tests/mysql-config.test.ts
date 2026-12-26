import assert from "node:assert/strict";
import test from "node:test";
import { mysqlConnectionUrl } from "../src/server/mysql-config";

test("MySQL connection preserves encoded credentials and driver options", () => {
  const url = new URL(
    mysqlConnectionUrl(
      "mysql://test%40user:test%23pass@127.0.0.1:3307/test_db?ssl=true&connectionLimit=8&acquireTimeout=12000&initializationTimeout=2000",
    ),
  );
  assert.equal(decodeURIComponent(url.username), "test@user");
  assert.equal(decodeURIComponent(url.password), "test#pass");
  assert.equal(url.port, "3307");
  assert.equal(url.pathname, "/test_db");
  assert.equal(url.searchParams.get("ssl"), "true");
  assert.equal(url.searchParams.get("connectionLimit"), "8");
  assert.equal(url.searchParams.get("acquireTimeout"), "12000");
  assert.equal(url.searchParams.get("initializationTimeout"), "2000");
});

test("MySQL uses UTC consistently and provides a default pool size", () => {
  const url = new URL(
    mysqlConnectionUrl("mysql://localhost/test_db?timezone=local"),
  );
  assert.equal(url.searchParams.get("timezone"), "+00:00");
  assert.equal(url.searchParams.get("connectionLimit"), "5");
  assert.equal(url.searchParams.get("acquireTimeout"), "5000");
  assert.equal(url.searchParams.get("initializationTimeout"), "1000");
});

test("invalid or obsolete database URLs are rejected without exposing credentials", () => {
  for (const input of [
    "invalid-private-value",
    "postgresql://user:private-value@localhost/db",
    "mysql://user:private-value@localhost/",
  ]) {
    assert.throws(
      () => mysqlConnectionUrl(input),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /DATABASE_URL/);
        assert.doesNotMatch(error.message, /private-value/);
        return true;
      },
    );
  }
});
