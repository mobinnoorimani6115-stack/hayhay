import "dotenv/config";
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { getDb } from "../../src/server/db";
import {
  registerCustomer,
  loginCustomer,
  logoutCustomer,
  readCustomerProfile,
} from "../../src/server/modules/identity";
import { ApplicationError } from "../../src/server/shared/errors";

const db = getDb();
after(() => db.$disconnect());
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const denied = (error: unknown) =>
  error instanceof ApplicationError && error.code === "UNAUTHORIZED";

test("customer registration persists a private profile across logout and login with isolated sessions", async () => {
  const namespace = randomUUID();
  const accounts = [0, 1].map((index) => ({
    fullName: `Temporary profile ${namespace} ${index}`,
    mobile:
      "09" +
      String(
        Number.parseInt(randomBytes(6).toString("hex"), 16) % 1_000_000_000,
      ).padStart(9, "0"),
    password: randomBytes(24).toString("base64url"),
  }));
  try {
    await assert.rejects(readCustomerProfile(), denied);
    await assert.rejects(readCustomerProfile("invalid"), denied);
    const first = await registerCustomer(accounts[0]);
    const second = await registerCustomer(accounts[1]);
    const profile = await readCustomerProfile(first.token);
    assert.deepEqual(Object.keys(profile).sort(), [
      "createdAt",
      "fullName",
      "mobile",
    ]);
    assert.equal(profile.fullName, accounts[0].fullName);
    assert.equal(profile.mobile, accounts[0].mobile);
    assert.ok(Number.isFinite(Date.parse(profile.createdAt)));
    assert.equal(
      (await readCustomerProfile(second.token)).mobile,
      accounts[1].mobile,
    );
    const stored = await db.user.findUniqueOrThrow({
      where: { mobile: accounts[0].mobile },
    });
    assert.notEqual(stored.passwordHash, accounts[0].password);
    assert.match(stored.passwordHash, /^scrypt-v1\$/);
    await logoutCustomer(first.token);
    await assert.rejects(readCustomerProfile(first.token), denied);
    const login = await loginCustomer({
      mobile: accounts[0].mobile,
      password: accounts[0].password,
    });
    assert.deepEqual(await readCustomerProfile(login.token), profile);
    await db.session.updateMany({
      where: { tokenHash: sha(login.token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await assert.rejects(readCustomerProfile(login.token), denied);
    await assert.rejects(
      registerCustomer(accounts[0]),
      (error) => error instanceof ApplicationError && error.code === "CONFLICT",
    );
  } finally {
    await db.$transaction(async (tx) => {
      const users = await tx.user.findMany({
        where: { fullName: { startsWith: `Temporary profile ${namespace} ` } },
        select: { id: true },
      });
      const ids = users.map((user) => user.id);
      await tx.session.deleteMany({ where: { userId: { in: ids } } });
      await tx.user.deleteMany({ where: { id: { in: ids } } });
      await tx.adminLoginThrottle.deleteMany({
        where: {
          OR: accounts.map((account) => ({
            key: {
              startsWith: "customer-login:account:",
              endsWith: sha(account.mobile),
            },
          })),
        },
      });
    });
  }
});
