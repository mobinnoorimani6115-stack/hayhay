import "server-only";
import { transactionDb } from "../../../shared/prisma-transaction";
import type { TransactionContext } from "../../../shared/transaction-context";
import { ApplicationError } from "../../../shared/errors";

export async function lockReceipt(
  ctx: TransactionContext,
  orderId: string,
  receiptId: string,
) {
  const db = transactionDb(ctx);
  await db.$queryRaw`SELECT id FROM Payment WHERE id=${receiptId} AND orderId=${orderId} FOR UPDATE`;
  const receipt = await db.payment.findFirst({
    where: { id: receiptId, orderId },
    select: { id: true, status: true, amountToman: true },
  });
  if (!receipt)
    throw new ApplicationError("NOT_FOUND", "رسید این سفارش پیدا نشد.");
  return {
    id: receipt.id,
    status: receipt.status,
    amountToman: String(receipt.amountToman),
  };
}

export async function approveReceiptRecord(
  ctx: TransactionContext,
  id: string,
  adminId: string,
  now: Date,
) {
  const result = await transactionDb(ctx).payment.updateMany({
    where: { id, status: "PENDING" },
    data: {
      status: "APPROVED",
      reviewedById: adminId,
      reviewedAt: now,
      rejectionReason: null,
    },
  });
  if (result.count !== 1)
    throw new ApplicationError("CONFLICT", "وضعیت رسید تغییر کرده است.");
}
