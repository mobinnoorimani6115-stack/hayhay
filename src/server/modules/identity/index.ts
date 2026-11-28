import "server-only";
import { getDb } from "../../db";
import { createIdentity } from "./application/identity";
import { identityCrypto } from "./infrastructure/crypto";
import { createPrismaIdentityRepository } from "./infrastructure/prisma-identity";

const identity = createIdentity(
  createPrismaIdentityRepository(getDb, (work) => getDb().$transaction(work)),
  identityCrypto,
);
export const loginAdmin = identity.login;
export const authenticateAdmin = identity.authenticate;
export const logoutAdmin = identity.logout;
/** Trusted local CLI only; no public HTTP signup or promotion endpoint. */
export const createInitialAdmin = identity.createInitialAdmin;
export const resetAdminPassword = identity.resetAdminPassword;
export { ADMIN_COOKIE, ADMIN_SESSION_SECONDS } from "./contracts";
export type { AdminActor } from "./contracts";
