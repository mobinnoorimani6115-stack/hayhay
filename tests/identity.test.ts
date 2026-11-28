import assert from "node:assert/strict";
import test from "node:test";
import { createIdentity } from "../src/server/modules/identity/application/identity";
import type {
  IdentityRepository,
  IdentityCrypto,
  LoginUser,
} from "../src/server/modules/identity/application/ports";
import { ApplicationError } from "../src/server/shared/errors";
import { assertSameOrigin, readJsonBody } from "../src/server/shared/request";

const token = "a".repeat(43);
const admin: LoginUser = {
  id: "test-admin",
  fullName: "test",
  role: "ADMIN",
  passwordHash: "hash",
};
function fixture(
  overrides: Partial<IdentityRepository> = {},
  user: LoginUser | null = admin,
) {
  const sessions: unknown[] = [],
    revoked: string[] = [];
  const repository: IdentityRepository = {
    consumeLoginBudget: async () => true,
    findUser: async () => user,
    createSession: async (...input) => {
      sessions.push(input);
      return { id: admin.id, fullName: admin.fullName, role: "ADMIN" };
    },
    getAdmin: async () => null,
    revokeSession: async (key) => {
      revoked.push(key);
    },
    createInitialAdmin: async () => ({
      id: admin.id,
      fullName: admin.fullName,
      role: "ADMIN",
    }),
    resetAdminPassword: async () => undefined,
    ...overrides,
  };
  const crypto: IdentityCrypto = {
    hashPassword: async () => "hashed",
    verifyPassword: async (password, hash) =>
      password === "correct" && hash === "hash",
    issueToken: () => token,
    hashToken: (value) => `hashed:${value}`,
  };
  return {
    identity: createIdentity(
      repository,
      crypto,
      () => new Date("2026-11-28T10:00:00Z"),
    ),
    sessions,
    revoked,
  };
}

test("admin login uses a generic denial for missing users, customers and incorrect passwords", async () => {
  for (const user of [null, { ...admin, role: "CUSTOMER" as const }, admin]) {
    await assert.rejects(
      fixture({}, user).identity.login({
        mobile: "09000000000",
        password: "wrong",
      }),
      (error) =>
        error instanceof ApplicationError &&
        error.code === "UNAUTHORIZED" &&
        !error.message.includes("CUSTOMER"),
    );
  }
});

test("login validates input and consumes durable attempt budget before password lookup", async () => {
  let lookedUp = false;
  const { identity } = fixture({
    consumeLoginBudget: async () => false,
    findUser: async () => {
      lookedUp = true;
      return admin;
    },
  });
  await assert.rejects(
    identity.login({
      mobile: "09000000000",
      password: "correct",
      role: "ADMIN",
    }),
    (error) =>
      error instanceof ApplicationError && error.code === "VALIDATION_ERROR",
  );
  await assert.rejects(
    identity.login({ mobile: "09000000000", password: "correct" }),
    (error) =>
      error instanceof ApplicationError && error.code === "RATE_LIMITED",
  );
  assert.equal(lookedUp, false);
});

test("login rotates tokens, hashes stored credentials and gives sessions an eight-hour expiry", async () => {
  const { identity, sessions, revoked } = fixture();
  const login = await identity.login(
    { mobile: "۰۹۰۰۰۰۰۰۰۰۰", password: "correct" },
    "b".repeat(43),
  );
  assert.equal(login.token, token);
  assert.equal(login.expiresAt.toISOString(), "2026-11-28T18:00:00.000Z");
  assert.deepEqual(sessions[0], [
    admin,
    `hashed:${token}`,
    login.expiresAt,
    `hashed:${"b".repeat(43)}`,
  ]);
  assert.equal(await identity.authenticate("forged-short-token"), null);
  await identity.logout(token);
  await identity.logout("bad");
  assert.deepEqual(revoked, [`hashed:${token}`]);
});

test("bootstrap requires strong passwords and does not accept a client-supplied role", async () => {
  const { identity } = fixture();
  await assert.rejects(
    identity.createInitialAdmin({
      mobile: "09000000000",
      fullName: "test",
      password: "short",
    }),
  );
  await assert.rejects(
    identity.createInitialAdmin({
      mobile: "09000000000",
      fullName: "test",
      password: "long-test-password",
      role: "ADMIN",
    }),
  );
});

test("admin mutations reject foreign or missing origins", () => {
  for (const origin of [undefined, "https://attacker.invalid", "null"]) {
    const request = new Request("http://localhost:3000/api/admin/login", {
      method: "POST",
      headers: origin ? { origin } : {},
    });
    assert.throws(
      () => assertSameOrigin(request),
      (error) =>
        error instanceof ApplicationError && error.code === "FORBIDDEN",
    );
  }
  assert.doesNotThrow(() =>
    assertSameOrigin(
      new Request("http://localhost:3000/api/admin/login", {
        headers: { origin: "http://localhost:3000" },
      }),
    ),
  );
  assert.doesNotThrow(() =>
    assertSameOrigin(
      new Request("http://localhost:3100/api/admin/login", {
        headers: {
          host: "127.0.0.1:3100",
          origin: "http://127.0.0.1:3100",
        },
      }),
    ),
  );
  assert.throws(() =>
    assertSameOrigin(
      new Request("http://localhost:3100/api/admin/login", {
        headers: {
          host: "localhost:3100",
          origin: "https://attacker.invalid",
          "x-forwarded-host": "attacker.invalid",
        },
      }),
    ),
  );
});

test("login JSON reader bounds streamed input and rejects malformed bodies", async () => {
  const request = (body: string, contentType = "application/json") =>
    new Request("http://localhost/login", {
      method: "POST",
      body,
      headers: { "content-type": contentType },
    });
  assert.deepEqual(await readJsonBody(request('{"ok":true}')), { ok: true });
  await assert.rejects(
    readJsonBody(request("x".repeat(4097))),
    (error) =>
      error instanceof ApplicationError && error.code === "BODY_TOO_LARGE",
  );
  await assert.rejects(readJsonBody(request("bad json")));
  await assert.rejects(readJsonBody(request("{}", "text/plain")));
});
