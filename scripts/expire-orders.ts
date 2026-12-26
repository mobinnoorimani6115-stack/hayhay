import "dotenv/config";
import { expireOrders } from "../src/server/workflows/checkout";
import { getDb } from "../src/server/db";
async function run() {
  try {
    const count = await expireOrders();
    console.log(`Expired orders released: ${count}`);
  } catch {
    console.error("Order expiry failed; no private details were logged.");
    process.exitCode = 1;
  } finally {
    await getDb().$disconnect();
  }
}
void run();
