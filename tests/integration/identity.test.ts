import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import test, { after } from "node:test";
import { getDb } from "../../src/server/db";
import { identityCrypto } from "../../src/server/modules/identity/infrastructure/crypto";
import { createIdentity } from "../../src/server/modules/identity/application/identity";
import { createPrismaIdentityRepository } from "../../src/server/modules/identity/infrastructure/prisma-identity";

const db = getDb();
after(() => db.$disconnect());

test("scrypt stores a salted hash and rejects wrong passwords and unsupported legacy hashes", async () => {
  const password = randomBytes(20).toString("base64url");
  const hash = await identityCrypto.hashPassword(password);
  assert.ok(hash.length < 191);
  assert.ok(!hash.includes(password));
  assert.equal(await identityCrypto.verifyPassword(password, hash), true);
  assert.equal(await identityCrypto.verifyPassword("wrong", hash), false);
  assert.equal(
    await identityCrypto.verifyPassword(password, "unsupported-test-hash"),
    false,
  );
});

test("session persistence hashes tokens, enforces role and expiry, rotates and revokes sessions", async () => {
  const rollback = new Error("Rollback session test");
  const scope = randomUUID();
  await assert.rejects(
    db.$transaction(
      async (tx) => {
        const existing = await tx.user.findFirst({ where: { role: "ADMIN" } });
        const admin =
          existing ??
          (await tx.user.create({
            data: {
              mobile: "09000000000",
              fullName: "Temporary test admin",
              passwordHash: "test-hash",
              role: "ADMIN",
            },
          }));
        const customer = await tx.user.create({
          data: {
            mobile: "09000000001",
            fullName: "Temporary customer",
            passwordHash: "test-hash",
          },
        });
        const repository = createPrismaIdentityRepository(
          () => tx,
          async (work) => work(tx),
          scope,
        );
        const identity = createIdentity(repository, {
          ...identityCrypto,
          verifyPassword: async () => true,
        });
        // This test checks transaction/session persistence; the real password KDF is tested separately.
        const first = await identity.login({
          mobile: admin.mobile,
          password: "test",
        });
        const stored = await tx.session.findUniqueOrThrow({
          where: { tokenHash: identityCrypto.hashToken(first.token) },
        });
        assert.notEqual(stored.tokenHash, first.token);
        assert.equal((await identity.authenticate(first.token))?.id, admin.id);
        const next = await identity.login(
          { mobile: admin.mobile, password: "test" },
          first.token,
        );
        assert.equal(await identity.authenticate(first.token), null);
        await tx.session.updateMany({
          where: { tokenHash: identityCrypto.hashToken(next.token) },
          data: { expiresAt: new Date(Date.now() - 1000) },
        });
        assert.equal(await identity.authenticate(next.token), null);
        await assert.rejects(
          identity.login({ mobile: customer.mobile, password: "test" }),
        );
        const customerToken = identityCrypto.issueToken();
        await tx.session.create({
          data: {
            userId: customer.id,
            tokenHash: identityCrypto.hashToken(customerToken),
            expiresAt: new Date(Date.now() + 60_000),
          },
        });
        assert.equal(await identity.authenticate(customerToken), null);
        await identity.logout(customerToken);
        assert.equal(
          await tx.session.count({
            where: { tokenHash: identityCrypto.hashToken(customerToken) },
          }),
          0,
        );
        await assert.rejects(
          identity.createInitialAdmin({
            mobile: "09000000002",
            fullName: "Second admin",
            password: "long-test-password",
          }),
        );
        // Exercise reset atomically inside this rollback-only transaction.
        await repository.resetAdminPassword(admin.mobile, "reset-test-hash");
        assert.equal(
          await tx.session.count({ where: { userId: admin.id } }),
          0,
        );
        await assert.rejects(
          repository.createSession(
            admin,
            identityCrypto.hashToken(identityCrypto.issueToken()),
            new Date(Date.now() + 60_000),
          ),
        );
        throw rollback;
      },
      { timeout: 30_000 },
    ),
    (error) => error === rollback,
  );
});

test("database attempt budgets serialize concurrent logins across repository instances", async () => {
  const scope = randomUUID();
  const repository = () =>
    createPrismaIdentityRepository(
      getDb,
      (work) => db.$transaction(work),
      scope,
    );
  const now = new Date();
  const account = identityCrypto.hashToken("temporary-account");
  try {
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        repository().consumeLoginBudget(account, now),
      ),
    );
    assert.equal(results.filter(Boolean).length, 5);
    assert.equal(await repository().consumeLoginBudget(account, now), false);
    assert.equal(
      await repository().consumeLoginBudget(
        account,
        new Date(now.getTime() + 16 * 60_000),
      ),
      true,
    );
    const future = new Date(now.getTime() + 16 * 60_000);
    const globalResults = await Promise.all(
      Array.from({ length: 31 }, (_, index) =>
        repository().consumeLoginBudget(
          identityCrypto.hashToken(`temporary-account-${index}`),
          future,
        ),
      ),
    );
    // The first request above consumed one of thirty global attempts.
    assert.equal(globalResults.filter(Boolean).length, 29);
  } finally {
    await db.adminLoginThrottle.deleteMany({
      where: { key: { startsWith: scope + ":" } },
    });
  }
});
