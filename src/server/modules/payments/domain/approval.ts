import { ApplicationError } from "../../../shared/errors";

export function assertReceiptApprovable(
  orderStatus: string,
  totalToman: string | null,
  receiptStatus: string,
  amountToman: string,
) {
  if (orderStatus !== "PAYMENT_UNDER_REVIEW" || receiptStatus !== "PENDING")
    throw new ApplicationError(
      "CONFLICT",
      "این رسید در وضعیت قابل تأیید نیست؛ سفارش را به‌روز کنید.",
    );
  if (
    totalToman === null ||
    BigInt(totalToman) <= 0n ||
    BigInt(totalToman) !== BigInt(amountToman)
  )
    throw new ApplicationError(
      "DATA_INTEGRITY_ERROR",
      "مبلغ رسید با سفارش تطبیق ندارد.",
    );
}
