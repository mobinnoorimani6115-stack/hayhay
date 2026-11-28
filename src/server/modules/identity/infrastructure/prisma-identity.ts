import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { ApplicationError } from "../../../shared/errors";
import type { IdentityRepository } from "../application/ports";

type Database = PrismaClient | Prisma.TransactionClient;
export function createPrismaIdentityRepository(
  provideDb: () => Database,
  transact: <T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ) => Promise<T>,
  scope = "admin-login",
): IdentityRepository {
  return {
    async consumeLoginBudget(accountKey, now) {
      const period = 15 * 60 * 1000;
      const start = Math.floor(now.getTime() / period) * period;
      await provideDb().adminLoginThrottle.deleteMany({
        where: { key: { startsWith: scope + ":" }, expiresAt: { lte: now } },
      });
      return transact(async (tx) => {
        const expiry = new Date(start + period);
        const globalKey = `${scope}:global:${start}`;
        await tx.$executeRaw`INSERT INTO AdminLoginThrottle (\`key\`, count, expiresAt) VALUES (${globalKey}, 1, ${expiry}) ON DUPLICATE KEY UPDATE count = count + 1`;
        const global = await tx.adminLoginThrottle.findUniqueOrThrow({
          where: { key: globalKey },
        });
        if (global.count > 30) return false;
        const accountKeyFull = `${scope}:account:${start}:${accountKey}`;
        await tx.$executeRaw`INSERT INTO AdminLoginThrottle (\`key\`, count, expiresAt) VALUES (${accountKeyFull}, 1, ${expiry}) ON DUPLICATE KEY UPDATE count = count + 1`;
        const account = await tx.adminLoginThrottle.findUniqueOrThrow({
          where: { key: accountKeyFull },
        });
        return account.count <= 5;
      });
    },
    findUser: (mobile) =>
      provideDb().user.findUnique({
        where: { mobile },
        select: { id: true, fullName: true, role: true, passwordHash: true },
      }),
    async createSession(user, tokenHash, expiresAt, oldTokenHash) {
      return transact(async (tx) => {
        // Password resets take this same lock before revoking sessions. A login
        // verified before a reset must not create a fresh session after it.
        await tx.$queryRaw`SELECT id FROM User WHERE id = ${user.id} FOR UPDATE`;
        const actor = await tx.user.findFirst({
          where: {
            id: user.id,
            role: "ADMIN",
            passwordHash: user.passwordHash,
          },
          select: { id: true, fullName: true, role: true },
        });
        if (!actor || actor.role !== "ADMIN")
          throw new ApplicationError(
            "UNAUTHORIZED",
            "شماره موبایل یا رمز عبور صحیح نیست.",
          );
        if (oldTokenHash)
          await tx.session.deleteMany({ where: { tokenHash: oldTokenHash } });
        await tx.session.deleteMany({
          where: { expiresAt: { lte: new Date() } },
        });
        await tx.session.create({
          data: { userId: actor.id, tokenHash, expiresAt },
        });
        return {
          id: actor.id,
          fullName: actor.fullName,
          role: "ADMIN" as const,
        };
      });
    },
    async getAdmin(tokenHash, now) {
      const session = await provideDb().session.findFirst({
        where: { tokenHash, expiresAt: { gt: now }, user: { role: "ADMIN" } },
        select: { user: { select: { id: true, fullName: true } } },
      });
      return session ? { ...session.user, role: "ADMIN" } : null;
    },
    async revokeSession(tokenHash) {
      await provideDb().session.deleteMany({ where: { tokenHash } });
    },
    async createInitialAdmin(input) {
      return transact(async (tx) => {
        if (
          await tx.user.findFirst({
            where: { OR: [{ role: "ADMIN" }, { mobile: input.mobile }] },
            select: { id: true },
          })
        ) {
          throw new ApplicationError(
            "CONFLICT",
            "حساب مدیر یا این شماره قبلاً وجود دارد؛ حساب موجود تغییر نکرد.",
          );
        }
        const user = await tx.user.create({
          data: { ...input, role: "ADMIN" },
          select: { id: true, fullName: true },
        });
        return { ...user, role: "ADMIN" };
      });
    },
    async resetAdminPassword(mobile, passwordHash) {
      await transact(async (tx) => {
        await tx.$queryRaw`SELECT id FROM User WHERE mobile = ${mobile} FOR UPDATE`;
        const user = await tx.user.findFirst({
          where: { mobile, role: "ADMIN" },
          select: { id: true },
        });
        if (!user)
          throw new ApplicationError(
            "NOT_FOUND",
            "حساب مدیر پیدا نشد؛ حساب دیگری تغییر نکرد.",
          );
        await tx.user.update({
          where: { id: user.id },
          data: { passwordHash },
        });
        await tx.session.deleteMany({ where: { userId: user.id } });
      });
    },
  };
}
