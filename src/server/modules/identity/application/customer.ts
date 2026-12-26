import { z } from "zod";
import { ApplicationError } from "../../../shared/errors";
import type { IdentityCrypto, LoginUser } from "./ports";
import type { CustomerProfileDTO } from "../contracts";

export interface CustomerActor {
  id: string;
  fullName: string;
  role: "CUSTOMER";
}
export interface CustomerRepository {
  budget(key: string, now: Date): Promise<boolean>;
  findUser(mobile: string): Promise<LoginUser | null>;
  register(input: {
    mobile: string;
    fullName: string;
    passwordHash: string;
  }): Promise<LoginUser>;
  session(
    user: LoginUser,
    hash: string,
    expiresAt: Date,
    previousHash?: string,
  ): Promise<CustomerActor>;
  actor(hash: string, now: Date): Promise<CustomerActor | null>;
  profile(hash: string, now: Date): Promise<CustomerProfileDTO | null>;
  revoke(hash: string): Promise<void>;
}
const mobile = z
  .string()
  .transform((value) =>
    value.replace(/[۰-۹٠-٩]/g, (digit) =>
      String(digit.charCodeAt(0) - (digit <= "٩" ? 1632 : 1776)),
    ),
  )
  .pipe(z.string().regex(/^09\d{9}$/));
const credentials = z.strictObject({
  mobile,
  password: z.string().min(1).max(128),
});
const registration = credentials.extend({
  password: z.string().min(12).max(128),
  fullName: z.string().trim().min(2).max(100),
});
const validToken = (token?: string) =>
  token && /^[A-Za-z0-9_-]{43}$/.test(token);
export function createCustomerIdentity(
  repo: CustomerRepository,
  crypto: IdentityCrypto,
  now: () => Date = () => new Date(),
) {
  async function enter(input: unknown, register: boolean, previous?: string) {
    const parsed = (register ? registration : credentials).safeParse(input);
    if (!parsed.success)
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "شماره و رمز را بررسی کنید؛ رمز ثبت‌نام حداقل ۱۲ نویسه است.",
      );
    const time = now();
    if (!(await repo.budget(crypto.hashToken(parsed.data.mobile), time)))
      throw new ApplicationError(
        "RATE_LIMITED",
        "تلاش‌ها زیاد است؛ ۱۵ دقیقهٔ دیگر امتحان کنید.",
      );
    let user: LoginUser | null;
    if (register) {
      const data = registration.parse(parsed.data);
      user = await repo.register({
        mobile: data.mobile,
        fullName: data.fullName,
        passwordHash: await crypto.hashPassword(data.password),
      });
    } else {
      user = await repo.findUser(parsed.data.mobile);
      const verified = await crypto.verifyPassword(
        parsed.data.password,
        user?.role === "CUSTOMER" ? user.passwordHash : null,
      );
      if (!verified || user?.role !== "CUSTOMER")
        throw new ApplicationError(
          "UNAUTHORIZED",
          "شماره موبایل یا رمز عبور صحیح نیست.",
        );
    }
    const token = crypto.issueToken(),
      expiresAt = new Date(time.getTime() + 8 * 60 * 60 * 1000);
    const actor = await repo.session(
      user,
      crypto.hashToken(token),
      expiresAt,
      validToken(previous) ? crypto.hashToken(previous!) : undefined,
    );
    return { actor, token, expiresAt };
  }
  return {
    async readProfile(token?: string): Promise<CustomerProfileDTO> {
      const profile = validToken(token)
        ? await repo.profile(crypto.hashToken(token!), now())
        : null;
      if (!profile)
        throw new ApplicationError(
          "UNAUTHORIZED",
          "برای مشاهدهٔ حساب وارد شوید.",
        );
      return profile;
    },
    login: (input: unknown, previous?: string) => enter(input, false, previous),
    register: (input: unknown, previous?: string) =>
      enter(input, true, previous),
    authenticate: (token?: string) =>
      validToken(token)
        ? repo.actor(crypto.hashToken(token!), now())
        : Promise.resolve(null),
    async logout(token?: string) {
      if (validToken(token)) await repo.revoke(crypto.hashToken(token!));
    },
  };
}
