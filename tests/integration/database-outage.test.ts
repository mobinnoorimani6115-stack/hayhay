import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:net";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../src/generated/prisma/client";
import { mysqlConnectionUrl } from "../../src/server/mysql-config";
import { apiResponse } from "../../src/server/shared/http";

test("an unreachable MySQL instance produces a safe 503 with the actual Prisma adapter", async () => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  // An unused local port simulates an outage without stopping the owner's database.
  const db = new PrismaClient({
    adapter: new PrismaMariaDb(
      mysqlConnectionUrl(
        `mysql://test:test@127.0.0.1:${address.port}/test?acquireTimeout=500&initializationTimeout=100&connectTimeout=100`,
      ),
    ),
  });
  const log = console.error;
  console.error = () => {};
  try {
    const response = await apiResponse(() => db.user.findFirst());
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, "SERVICE_UNAVAILABLE");
  } finally {
    console.error = log;
    await db.$disconnect();
  }
});
