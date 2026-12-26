import "server-only";
import { getDb } from "../../db";
import { createIdentity } from "./application/identity";
import { identityCrypto } from "./infrastructure/crypto";
import { createPrismaIdentityRepository } from "./infrastructure/prisma-identity";
import { createCustomerIdentity } from "./application/customer";
import { customerRepository } from "./infrastructure/customer";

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
const customer = createCustomerIdentity(customerRepository(), identityCrypto);
export const loginCustomer = customer.login;
export const registerCustomer = customer.register;
export const authenticateCustomer = customer.authenticate;
export const readCustomerProfile = customer.readProfile;
export const logoutCustomer = customer.logout;
export const CUSTOMER_COOKIE = "naypolika_customer_session";
export type { CustomerActor } from "./application/customer";
const receiptBudget = createPrismaIdentityRepository(
  getDb,
  (work) => getDb().$transaction(work),
  "receipt-upload",
);
export const consumeReceiptUploadBudget = (actorId: string) =>
  receiptBudget.consumeLoginBudget(
    identityCrypto.hashToken(actorId),
    new Date(),
  );
