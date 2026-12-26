import "server-only";
import { getDb } from "../../../db";
import { transactionDb } from "../../../shared/prisma-transaction";
import type { TransactionContext } from "../../../shared/transaction-context";
import type { ReceiptDTO } from "../contracts";
import type { Prisma } from "@/generated/prisma/client";
const select = {
  id: true,
  orderId: true,
  status: true,
  createdAt: true,
  rejectionReason: true,
  receiptStorageKey: true,
  receiptMimeType: true,
  receiptSizeBytes: true,
} satisfies Prisma.PaymentSelect;
type Row = Prisma.PaymentGetPayload<{ select: typeof select }>;
interface StoredReceipt {
  id: string;
  orderId: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: Date;
  rejectionReason: string | null;
  receiptStorageKey: string;
  receiptMimeType: string;
  receiptSizeBytes: number;
}
function storedReceipt(row: Row): StoredReceipt {
  return {
    id: row.id,
    orderId: row.orderId,
    status: row.status,
    createdAt: row.createdAt,
    rejectionReason: row.rejectionReason,
    receiptStorageKey: row.receiptStorageKey,
    receiptMimeType: row.receiptMimeType,
    receiptSizeBytes: row.receiptSizeBytes,
  };
}
export function receiptDTO(row: StoredReceipt): ReceiptDTO {
  return {
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    rejectionReason: row.rejectionReason,
    downloadUrl: `/api/orders/${row.orderId}/receipts/${row.id}/file`,
  };
}
export async function findReceipt(id: string, context?: TransactionContext) {
  const row = await (
    context ? transactionDb(context) : getDb()
  ).payment.findUnique({
    where: { id },
    select,
  });
  return row ? storedReceipt(row) : null;
}
export async function listReceipts(orderId: string): Promise<ReceiptDTO[]> {
  const rows = await getDb().payment.findMany({
    where: { orderId },
    select,
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return rows.map(receiptDTO);
}
export async function recordReceipt(
  context: TransactionContext,
  data: {
    id: string;
    orderId: string;
    amountToman: bigint;
    receiptStorageKey: string;
    receiptMimeType: string;
    receiptSizeBytes: number;
  },
) {
  return storedReceipt(
    await transactionDb(context).payment.create({ data, select }),
  );
}
