import "dotenv/config";
import { reconcileReceiptFiles } from "../src/server/modules/payments";
import { getDb } from "../src/server/db";
async function main() {
  try {
    if (!process.argv.includes("--offline"))
      throw new Error("Offline maintenance is required.");
    console.log(
      `Old unattached receipt files removed: ${await reconcileReceiptFiles(true)}`,
    );
  } catch {
    console.error(
      "Receipt cleanup failed. Stop all site instances and use --offline; no private file details were logged.",
    );
    process.exitCode = 1;
  } finally {
    await getDb().$disconnect();
  }
}
void main();
