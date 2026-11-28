import { z } from "zod";
import { ApplicationError } from "../../../shared/errors";
import { ADMIN_SESSION_SECONDS } from "../contracts";
import type { IdentityRepository, IdentityCrypto } from "./ports";

const mobile = z
  .string()
  .transform((value) =>
    value.replace(/[۰-۹٠-٩]/g, (digit) =>
      String(digit.charCodeAt(0) - (digit <= "٩" ? 1632 : 1776)),
    ),
  )
  .pipe(z.string().regex(/^09\d{9}$/));
const loginInput = z.strictObject({
  mobile,
  password: z.string().min(1).max(128),
});
const initialInput = z.strictObject({
  mobile,
  fullName: z.string().trim().min(1).max(100),
  password: z.string().min(12).max(128),
});
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const denied = () =>
  new ApplicationError("UNAUTHORIZED", "شماره موبایل یا رمز عبور صحیح نیست.");

export function createIdentity(
  repository: IdentityRepository,
  crypto: IdentityCrypto,
  now: () => Date = () => new Date(),
) {
  return {
    async login(input: unknown, oldToken?: string) {
      const parsed = loginInput.safeParse(input);
      if (!parsed.success)
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "شماره موبایل و رمز عبور را بررسی کنید.",
        );
      const time = now();
      if (
        !(await repository.consumeLoginBudget(
          crypto.hashToken(parsed.data.mobile),
          time,
        ))
      ) {
        throw new ApplicationError(
          "RATE_LIMITED",
          "تعداد تلاش‌ها زیاد است. ۱۵ دقیقهٔ دیگر دوباره امتحان کنید.",
        );
      }
      const user = await repository.findUser(parsed.data.mobile);
      const verified = await crypto.verifyPassword(
        parsed.data.password,
        user?.role === "ADMIN" ? user.passwordHash : null,
      );
      if (!verified || !user || user.role !== "ADMIN") throw denied();
      const token = crypto.issueToken();
      const expiresAt = new Date(time.getTime() + ADMIN_SESSION_SECONDS * 1000);
      const actor = await repository.createSession(
        user,
        crypto.hashToken(token),
        expiresAt,
        oldToken && tokenPattern.test(oldToken)
          ? crypto.hashToken(oldToken)
          : undefined,
      );
      return { actor, token, expiresAt };
    },
    async authenticate(token: string | undefined) {
      if (!token || !tokenPattern.test(token)) return null;
      return repository.getAdmin(crypto.hashToken(token), now());
    },
    async logout(token: string | undefined) {
      if (token && tokenPattern.test(token))
        await repository.revokeSession(crypto.hashToken(token));
    },
    async createInitialAdmin(input: unknown) {
      const parsed = initialInput.safeParse(input);
      if (!parsed.success)
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "شماره موبایل معتبر، نام و رمز ۱۲ تا ۱۲۸ نویسه‌ای لازم است.",
        );
      return repository.createInitialAdmin({
        mobile: parsed.data.mobile,
        fullName: parsed.data.fullName,
        passwordHash: await crypto.hashPassword(parsed.data.password),
      });
    },
    async resetAdminPassword(input: unknown) {
      const parsed = initialInput.omit({ fullName: true }).safeParse(input);
      if (!parsed.success)
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "شماره معتبر و رمز ۱۲ تا ۱۲۸ نویسه‌ای لازم است.",
        );
      await repository.resetAdminPassword(
        parsed.data.mobile,
        await crypto.hashPassword(parsed.data.password),
      );
    },
  };
}
