import type { AdminActor } from "../contracts";

export interface LoginUser {
  id: string;
  fullName: string;
  role: "ADMIN" | "CUSTOMER";
  passwordHash: string;
}

export interface IdentityRepository {
  consumeLoginBudget(accountKey: string, now: Date): Promise<boolean>;
  findUser(mobile: string): Promise<LoginUser | null>;
  createSession(
    user: LoginUser,
    tokenHash: string,
    expiresAt: Date,
    oldTokenHash?: string,
  ): Promise<AdminActor>;
  getAdmin(tokenHash: string, now: Date): Promise<AdminActor | null>;
  revokeSession(tokenHash: string): Promise<void>;
  createInitialAdmin(input: {
    mobile: string;
    fullName: string;
    passwordHash: string;
  }): Promise<AdminActor>;
  resetAdminPassword(mobile: string, passwordHash: string): Promise<void>;
}

export interface IdentityCrypto {
  hashPassword(password: string): Promise<string>;
  verifyPassword(password: string, hash: string | null): Promise<boolean>;
  issueToken(): string;
  hashToken(value: string): string;
}
