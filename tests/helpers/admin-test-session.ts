// Trusted local browser-test setup only. No HTTP endpoint and no password changes.
import "dotenv/config";
import { randomBytes, createHash } from "node:crypto";
import { getDb } from "../../src/server/db";
const db = getDb();
async function main() {
  if (process.argv[2] === "create") {
    const admin = await db.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true },
    });
    if (!admin)
      throw new Error("A local admin is required for checkout browser tests.");
    const token = randomBytes(32).toString("base64url");
    await db.session.create({
      data: {
        userId: admin.id,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        expiresAt: new Date(Date.now() + 5 * 60000),
      },
    });
    // Captured privately by execFileSync; browser trace/video are disabled.
    process.stdout.write(token);
  } else if (process.argv[2] === "revoke") {
    const token = process.env.CHECKOUT_ADMIN_TEST_TOKEN;
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token))
      throw new Error("Missing test session.");
    await db.session.deleteMany({
      where: { tokenHash: createHash("sha256").update(token).digest("hex") },
    });
  } else throw new Error("Use create or revoke.");
}
main()
  .catch(() => {
    console.error("Checkout test admin session setup failed.");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
