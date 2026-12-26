"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { OrderDTO } from "@/server/modules/orders/contracts";
import { useCommand } from "./use-command";
export function OrderActions({
  order,
  admin,
}: {
  order: OrderDTO;
  admin: boolean;
}) {
  const router = useRouter(),
    { busy, error, execute } = useCommand();
  async function confirm() {
    if (
      await execute(`/api/orders/${order.id}/confirm`, {
        version: order.quoteVersion,
      })
    )
      router.refresh();
  }
  async function quote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(
      new FormData(event.currentTarget).get("shipping") ?? "",
    ).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
    if (
      await execute(`/api/admin/orders/${order.id}/quote`, {
        shippingToman: value,
        version: order.quoteVersion,
      })
    )
      router.refresh();
  }
  async function cancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      await execute(`/api/admin/orders/${order.id}/cancel`, {
        reason: String(new FormData(event.currentTarget).get("reason") ?? ""),
      })
    )
      router.refresh();
  }
  return (
    <div className="order-actions">
      <button
        className="button button-white"
        onClick={() => router.refresh()}
        disabled={busy}
      >
        به‌روزرسانی وضعیت
      </button>
      {!admin && order.status === "AWAITING_CUSTOMER_CONFIRMATION" && (
        <button
          className="button button-yellow"
          onClick={confirm}
          disabled={busy}
        >
          تأیید مبلغ نهایی و ادامه به کارت‌به‌کارت
        </button>
      )}
      {admin &&
        ["AWAITING_SHIPPING_QUOTE", "AWAITING_CUSTOMER_CONFIRMATION"].includes(
          order.status,
        ) && (
          <form onSubmit={quote} className="checkout-form">
            <label>
              هزینهٔ حمل (تومان)
              <input
                name="shipping"
                inputMode="numeric"
                pattern="[0-9۰-۹]+"
                required
                dir="ltr"
                maxLength={16}
                defaultValue={order.shippingToman ?? ""}
              />
            </label>
            <button className="button button-yellow" disabled={busy}>
              اعلام هزینهٔ حمل
            </button>
          </form>
        )}
      {admin &&
        [
          "AWAITING_SHIPPING_QUOTE",
          "AWAITING_CUSTOMER_CONFIRMATION",
          "AWAITING_PAYMENT",
        ].includes(order.status) && (
          <form onSubmit={cancel} className="checkout-form">
            <label>
              دلیل لغو
              <input name="reason" minLength={2} maxLength={500} required />
            </label>
            <p>
              فقط اگر وجهی دریافت نشده است لغو کنید؛ موجودی رزروشده آزاد می‌شود.
            </p>
            <button className="button button-white" disabled={busy}>
              لغو سفارش
            </button>
          </form>
        )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function CopyCard({ number }: { number: string }) {
  const [message, setMessage] = useState("");
  return (
    <>
      <button
        className="button button-white"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(number);
            setMessage("شمارهٔ کارت کپی شد.");
          } catch {
            setMessage("شمارهٔ کارت را انتخاب و کپی کنید.");
          }
        }}
      >
        کپی شمارهٔ کارت
      </button>
      <span role="status">{message}</span>
    </>
  );
}
