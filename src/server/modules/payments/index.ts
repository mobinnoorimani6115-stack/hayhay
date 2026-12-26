import "server-only";
export { assertReceiptApprovable } from "./domain/approval";
export { lockReceipt, approveReceiptRecord } from "./infrastructure/approval";
export { reconcileReceiptFiles } from "./infrastructure/reconcile";
export {
  prepareReceipt,
  readReceiptFile,
  removeReceiptFile,
} from "./infrastructure/receipt-files";
export {
  findReceipt,
  listReceipts,
  recordReceipt,
  receiptDTO,
} from "./infrastructure/receipts";
export type { ReceiptUpload, ReceiptDTO } from "./contracts";
import type { TransferInstructions } from "../orders/contracts";
export function getTransferInstructions(): TransferInstructions {
  const cardNumber = process.env.PAYMENT_CARD_NUMBER?.replace(
      /[۰-۹٠-٩]/g,
      (d) => String(d.charCodeAt(0) - (d <= "٩" ? 1632 : 1776)),
    ).replace(/[\s-]/g, ""),
    holder = process.env.PAYMENT_CARD_HOLDER?.trim();
  if (
    !cardNumber ||
    !/^\d{16}$/.test(cardNumber) ||
    /^(\d)\1+$/.test(cardNumber) ||
    !holder ||
    holder.length > 100
  )
    return { configured: false };
  return { configured: true, cardNumber, holder };
}
