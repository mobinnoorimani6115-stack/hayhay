import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { authenticateAdmin } from "../modules/identity";
import {
  claimCommand,
  finishCommand,
  lockOrder,
  markPaid,
  readOwned,
  reservationLines,
} from "../modules/orders";
import {
  approveReceiptRecord,
  assertReceiptApprovable,
  lockReceipt,
} from "../modules/payments";
import { consume } from "../modules/inventory";
import { notifyOrderConfirmed } from "../modules/notifications";
import { orderAudit } from "../modules/audit";
import { runTransaction } from "../shared/prisma-transaction";
import { ApplicationError } from "../shared/errors";

export async function approveReceipt(
  token: string | undefined,
  orderId: string,
  input: unknown,
  key: string | null,
) {
  // Authorize again even for a replay of a previously committed command.
  const actor = await authenticateAdmin(token);
  if (!actor) throw new ApplicationError("UNAUTHORIZED", "ورود مدیر لازم است.");
  const parsed = z.strictObject({ receiptId: z.uuid() }).safeParse(input);
  if (
    !z.uuid().safeParse(orderId).success ||
    !parsed.success ||
    !key ||
    !/^[A-Za-z0-9_-]{8,64}$/.test(key)
  )
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "اطلاعات تأیید رسید معتبر نیست.",
    );
  key = key.toLowerCase();
  const receiptId = parsed.data.receiptId;
  const payloadHash = createHash("sha256")
    .update(JSON.stringify({ orderId, receiptId }))
    .digest("hex");
  await runTransaction(async (ctx) => {
    const previous = await claimCommand(
      ctx,
      actor.id,
      "approve-receipt",
      key,
      payloadHash,
    );
    const { order, userId } = await lockOrder(ctx, orderId);
    const receipt = await lockReceipt(ctx, orderId, receiptId);
    if (
      previous ||
      (order.status === "PAID" && receipt.status === "APPROVED")
    ) {
      if (order.status !== "PAID" || receipt.status !== "APPROVED")
        throw new ApplicationError(
          "DATA_INTEGRITY_ERROR",
          "نتیجهٔ تأیید رسید سازگار نیست.",
        );
      if (previous && previous !== orderId)
        throw new ApplicationError("CONFLICT", "درخواست با سفارش تطبیق ندارد.");
      await finishCommand(ctx, actor.id, "approve-receipt", key, orderId);
      return;
    }
    assertReceiptApprovable(
      order.status,
      order.totalToman,
      receipt.status,
      receipt.amountToman,
    );
    await consume(ctx, orderId, await reservationLines(ctx, orderId));
    await approveReceiptRecord(ctx, receiptId, actor.id, new Date());
    await markPaid(ctx, orderId);
    await notifyOrderConfirmed(ctx, userId, orderId, order.number);
    await orderAudit(ctx, actor.id, "RECEIPT_APPROVED", orderId);
    await finishCommand(ctx, actor.id, "approve-receipt", key, orderId);
  });
  const result = await readOwned(orderId, actor.id, true);
  if (!result) throw new ApplicationError("NOT_FOUND", "سفارش پیدا نشد.");
  return result;
}
