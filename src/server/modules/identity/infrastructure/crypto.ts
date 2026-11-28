import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { IdentityCrypto } from "../application/ports";

const options = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });

export const identityCrypto: IdentityCrypto = {
  async hashPassword(password) {
    const salt = randomBytes(16);
    const hash = await derive(password, salt);
    return `scrypt-v1$${salt.toString("base64url")}$${hash.toString("base64url")}`;
  },
  async verifyPassword(password, stored) {
    const parts = stored?.match(
      /^scrypt-v1\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{86})$/,
    );
    // Unknown users and unsupported hashes incur the same expensive password derivation.
    const salt = parts
      ? Buffer.from(parts[1], "base64url")
      : Buffer.alloc(16, 1);
    const expected = parts
      ? Buffer.from(parts[2], "base64url")
      : Buffer.alloc(64);
    const actual = await derive(password, salt);
    return timingSafeEqual(actual, expected) && Boolean(parts);
  },
  issueToken: () => randomBytes(32).toString("base64url"),
  hashToken: (value) => createHash("sha256").update(value).digest("hex"),
};
