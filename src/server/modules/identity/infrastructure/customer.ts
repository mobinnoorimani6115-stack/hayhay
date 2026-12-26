import "server-only";
import { getDb } from "../../../db";
import { ApplicationError } from "../../../shared/errors";
import type { CustomerRepository } from "../application/customer";
import { createPrismaIdentityRepository } from "./prisma-identity";

export function customerRepository(): CustomerRepository {
  const common = createPrismaIdentityRepository(
    getDb,
    (work) => getDb().$transaction(work),
    "customer-login",
  );
  return {
    budget: common.consumeLoginBudget,
    findUser: common.findUser,
    revoke: common.revokeSession,
    async profile(tokenHash, now) {
      const session = await getDb().session.findFirst({
        where: {
          tokenHash,
          expiresAt: { gt: now },
          user: { role: "CUSTOMER" },
        },
        select: {
          user: { select: { fullName: true, mobile: true, createdAt: true } },
        },
      });
      return session
        ? {
            fullName: session.user.fullName,
            mobile: session.user.mobile,
            createdAt: session.user.createdAt.toISOString(),
          }
        : null;
    },
    async register(input) {
      try {
        return await getDb().user.create({
          data: { ...input, role: "CUSTOMER" },
          select: { id: true, fullName: true, passwordHash: true, role: true },
        });
      } catch (error) {
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "P2002"
        )
          throw new ApplicationError(
            "CONFLICT",
            "امکان ساخت این حساب نیست؛ اگر قبلاً ثبت‌نام کرده‌اید وارد شوید.",
          );
        throw error;
      }
    },
    async session(user, tokenHash, expiresAt, previousHash) {
      return getDb().$transaction(async (db) => {
        await db.$queryRaw`SELECT id FROM User WHERE id=${user.id} FOR UPDATE`;
        const actor = await db.user.findFirst({
          where: {
            id: user.id,
            role: "CUSTOMER",
            passwordHash: user.passwordHash,
          },
          select: { id: true, fullName: true },
        });
        if (!actor)
          throw new ApplicationError("UNAUTHORIZED", "ورود معتبر نیست.");
        if (previousHash)
          await db.session.deleteMany({
            where: { tokenHash: previousHash, userId: user.id },
          });
        await db.session.create({
          data: { userId: user.id, tokenHash, expiresAt },
        });
        return { ...actor, role: "CUSTOMER" as const };
      });
    },
    async actor(tokenHash, now) {
      const session = await getDb().session.findFirst({
        where: {
          tokenHash,
          expiresAt: { gt: now },
          user: { role: "CUSTOMER" },
        },
        select: { user: { select: { id: true, fullName: true } } },
      });
      return session ? { ...session.user, role: "CUSTOMER" } : null;
    },
  };
}
