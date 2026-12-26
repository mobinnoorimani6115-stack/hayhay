import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  authenticateCustomer,
  authenticateAdmin,
  consumeReceiptUploadBudget,
} from "../modules/identity";
import {
  claimCommand,
  finishCommand,
  lockOrder,
  readOwned,
  markReceiptSubmitted,
  assertDeadline,
} from "../modules/orders";
import {
  prepareReceipt,
  removeReceiptFile,
  readReceiptFile,
  findReceipt,
  receiptDTO,
  recordReceipt,
  type ReceiptUpload,
} from "../modules/payments";
import { assertReserved } from "../modules/inventory";
import { orderAudit } from "../modules/audit";
import { runTransaction } from "../shared/prisma-transaction";
import { ApplicationError } from "../shared/errors";

function validId(id: string) {
  if (!z.uuid().safeParse(id).success)
    throw new ApplicationError("NOT_FOUND", "رسید یا سفارش پیدا نشد.");
}
function submissionId(actorId: string, key: string) {
  const hex = createHash("sha256")
    .update(`receipt:${actorId}:${key}`)
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
async function cleanupFile(key: string) {
  try {
    await removeReceiptFile(key);
  } catch {
    console.error(JSON.stringify({ code: "RECEIPT_CLEANUP_FAILED" }));
  }
}
export async function submitReceipt(
  token: string | undefined,
  orderId: string,
  key: string | null,
  load: () => Promise<ReceiptUpload>,
) {
  const actor = await authenticateCustomer(token);
  if (!actor)
    throw new ApplicationError("UNAUTHORIZED", "ابتدا وارد حساب خود شوید.");
  validId(orderId);
  if (!key || !/^[A-Za-z0-9_-]{8,64}$/.test(key))
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "کلید ارسال رسید معتبر نیست.",
    );
  key = key.toLowerCase(); // Match MySQL's case-insensitive key collation.
  const order = await readOwned(orderId, actor.id, false);
  if (!order) throw new ApplicationError("NOT_FOUND", "سفارش پیدا نشد.");
  const receiptId = submissionId(actor.id, key),
    existing = await findReceipt(receiptId);
  if (!existing) {
    if (order.status !== "AWAITING_PAYMENT")
      throw new ApplicationError(
        "CONFLICT",
        "ارسال رسید در وضعیت فعلی مجاز نیست؛ وضعیت سفارش را به‌روز کنید.",
      );
    assertDeadline(order.expiresAt, new Date());
  }
  if (!(await consumeReceiptUploadBudget(actor.id)))
    throw new ApplicationError(
      "RATE_LIMITED",
      "تعداد ارسال‌ها زیاد است؛ ۱۵ دقیقهٔ دیگر امتحان کنید.",
    );
  const upload = await load();
  const payloadHash = createHash("sha256")
    .update(orderId)
    .update("\0" + upload.mimeType + "\0")
    .update(upload.bytes)
    .digest("hex");
  const file = existing ? null : await prepareReceipt(upload);
  try {
    const result = await runTransaction(async (ctx) => {
      const previous = await claimCommand(
        ctx,
        actor.id,
        "upload-receipt",
        key,
        payloadHash,
      );
      const current = await lockOrder(ctx, orderId);
      if (current.userId !== actor.id)
        throw new ApplicationError("NOT_FOUND", "سفارش پیدا نشد.");
      if (previous) {
        const saved = await findReceipt(receiptId, ctx);
        if (!saved || saved.orderId !== orderId)
          throw new ApplicationError(
            "DATA_INTEGRITY_ERROR",
            "رسید ثبت‌شده در دسترس نیست.",
          );
        return saved;
      }
      assertDeadline(current.order.expiresAt, new Date());
      if (
        current.order.status !== "AWAITING_PAYMENT" ||
        current.order.totalToman === null ||
        !file
      )
        throw new ApplicationError(
          "CONFLICT",
          "رسید قبلاً ثبت شده یا وضعیت سفارش تغییر کرده است.",
        );
      const saved = await recordReceipt(ctx, {
        id: receiptId,
        orderId,
        amountToman: BigInt(current.order.totalToman),
        receiptStorageKey: file.key,
        receiptMimeType: file.mimeType,
        receiptSizeBytes: file.size,
      });
      await assertReserved(ctx, orderId, new Date());
      await markReceiptSubmitted(ctx, orderId);
      await orderAudit(ctx, actor.id, "RECEIPT_SUBMITTED", orderId);
      await finishCommand(ctx, actor.id, "upload-receipt", key, orderId);
      return saved;
    });
    if (file && result.receiptStorageKey !== file.key)
      await cleanupFile(file.key);
    return receiptDTO(result);
  } catch (error) {
    if (file) {
      // If commit acknowledgement was lost, keep an attached file. On an unknown
      // database outcome prefer an orphan to deleting a successfully saved receipt.
      try {
        const saved = await findReceipt(receiptId);
        if (saved?.receiptStorageKey !== file.key) await cleanupFile(file.key);
      } catch {
        /* Database unavailable: offline reconciliation can remove an orphan. */
      }
    }
    throw error;
  }
}
export async function downloadReceipt(
  customerToken: string | undefined,
  adminToken: string | undefined,
  orderId: string,
  receiptId: string,
) {
  validId(orderId);
  validId(receiptId);
  const customer = await authenticateCustomer(customerToken);
  const owned = customer ? await readOwned(orderId, customer.id, false) : null;
  if (!owned) {
    const admin = await authenticateAdmin(adminToken);
    if (!admin)
      throw new ApplicationError(
        customer ? "NOT_FOUND" : "UNAUTHORIZED",
        "رسید در دسترس نیست.",
      );
    if (!(await readOwned(orderId, admin.id, true)))
      throw new ApplicationError("NOT_FOUND", "رسید پیدا نشد.");
  }
  const receipt = await findReceipt(receiptId);
  if (!receipt || receipt.orderId !== orderId)
    throw new ApplicationError("NOT_FOUND", "رسید پیدا نشد.");
  return {
    bytes: await readReceiptFile(receipt.receiptStorageKey),
    mimeType: receipt.receiptMimeType,
  };
}
