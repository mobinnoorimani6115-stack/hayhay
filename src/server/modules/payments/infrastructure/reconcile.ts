import "server-only";
import { getDb } from "../../../db";
import { oldReceiptKeys, removeReceiptFile } from "./receipt-files";
/** Offline maintenance only. All application instances must be stopped first. */
export async function reconcileReceiptFiles(offline: boolean) {
  if (!offline)
    throw new Error(
      "Stop all upload servers and explicitly select offline maintenance.",
    );
  let removed = 0;
  for (const key of await oldReceiptKeys()) {
    if (await getDb().payment.count({ where: { receiptStorageKey: key } }))
      continue;
    await removeReceiptFile(key);
    removed++;
  }
  return removed;
}
