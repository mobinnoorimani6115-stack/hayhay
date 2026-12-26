"use client";
import { useRouter } from "next/navigation";
import { useCommand } from "./use-command";

export function ReceiptApproval({
  orderId,
  receiptId,
}: {
  orderId: string;
  receiptId: string;
}) {
  const router = useRouter();
  const { execute, busy, error } = useCommand();
  return (
    <div className="receipt-review-actions">
      <p className="muted">
        پس از بررسی واریز و تطبیق مبلغ، رسید را تأیید کنید. سفارش تأیید و پیام
        آن در حساب مشتری ثبت می‌شود.
      </p>
      <button
        className="button button-yellow"
        disabled={busy}
        onClick={async () => {
          if (
            await execute(`/api/admin/orders/${orderId}/approve-receipt`, {
              receiptId,
            })
          )
            router.refresh();
        }}
      >
        {busy ? "در حال تأیید…" : "تأیید رسید و سفارش"}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
