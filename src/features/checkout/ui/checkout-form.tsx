"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/features/cart/client";
import type { OrderDTO } from "@/server/modules/orders/contracts";
import { orderMoney } from "../index";
import { useCommand } from "./use-command";
type Preview = {
  items: OrderDTO["items"];
  subtotalToman: string;
  isTest: boolean;
  reservationHours: number;
};
export function CheckoutForm() {
  const { items, clear } = useCart(),
    router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null),
    [loadError, setLoadError] = useState("");
  const { busy, error, execute } = useCommand();
  const cart = JSON.stringify(
    items.map((item) => ({
      sku: `NP-${item.variantId.toUpperCase()}`,
      quantity: item.quantity,
    })),
  );
  useEffect(() => {
    if (cart === "[]") return;
    const controller = new AbortController();
    fetch("/api/checkout/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: JSON.parse(cart) }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error?.message ?? "دریافت مبلغ انجام نشد.");
        return result.data;
      })
      .then((value: Preview) => {
        setPreview(value);
        setLoadError("");
      })
      .catch((reason: Error) => {
        if (reason.name !== "AbortError") setLoadError(reason.message);
      });
    return () => controller.abort();
  }, [cart]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview) return;
    const values = new FormData(event.currentTarget);
    const address = Object.fromEntries(
      ["recipient", "phone", "province", "city", "street", "postalCode"].map(
        (key) => [key, String(values.get(key) ?? "")],
      ),
    );
    const result = await execute<OrderDTO>("/api/checkout/place", {
      items: JSON.parse(cart),
      address,
      expectedSubtotalToman: preview.subtotalToman,
    });
    if (result) {
      clear();
      router.push(`/orders/${result.id}`);
      router.refresh();
    }
  }
  if (!items.length)
    return (
      <div className="empty-state">
        <h2>سبد خرید خالی است</h2>
        <Link href="/products" className="button button-yellow">
          انتخاب محصولات
        </Link>
      </div>
    );
  if (loadError)
    return (
      <div className="notice" role="alert">
        {loadError} <Link href="/cart">بازگشت به سبد</Link>
      </div>
    );
  if (!preview) return <p role="status">در حال دریافت مبلغ محصولات…</p>;
  return (
    <div className="checkout-grid">
      <form onSubmit={submit} className="checkout-form admin-panel">
        <h2>نشانی تحویل</h2>
        <label>
          نام گیرنده
          <input
            name="recipient"
            required
            minLength={2}
            maxLength={100}
            autoComplete="name"
          />
        </label>
        <label>
          موبایل گیرنده
          <input
            name="phone"
            required
            inputMode="tel"
            dir="ltr"
            minLength={11}
            maxLength={11}
            autoComplete="tel"
          />
        </label>
        <div className="checkout-fields">
          <label>
            استان
            <input
              name="province"
              required
              minLength={2}
              maxLength={80}
              autoComplete="address-level1"
            />
          </label>
          <label>
            شهر
            <input
              name="city"
              required
              minLength={2}
              maxLength={80}
              autoComplete="address-level2"
            />
          </label>
        </div>
        <label>
          نشانی کامل
          <textarea
            name="street"
            required
            minLength={2}
            maxLength={500}
            autoComplete="street-address"
          />
        </label>
        <label>
          کد پستی ده‌رقمی
          <input
            name="postalCode"
            required
            inputMode="numeric"
            dir="ltr"
            minLength={10}
            maxLength={10}
            autoComplete="postal-code"
          />
        </label>
        <p>
          آدرس و مبلغ این سفارش پس از ثبت نگهداری می‌شوند. هزینهٔ حمل را مدیر
          اعلام می‌کند و پیش از پرداخت آن را تأیید می‌کنید.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button button-yellow" disabled={busy}>
          {busy ? "در حال ثبت…" : "ثبت سفارش و درخواست هزینهٔ حمل"}
        </button>
      </form>
      <aside className="cart-summary">
        <h2>خلاصهٔ سفارش</h2>
        {preview.items.map((item) => (
          <div key={item.sku}>
            <span>
              {item.name} × {item.quantity}
            </span>
            <strong>{orderMoney(item.totalToman)}</strong>
          </div>
        ))}
        <div>
          <span>جمع محصولات</span>
          <strong>{orderMoney(preview.subtotalToman)}</strong>
        </div>
        <div>
          <span>حمل</span>
          <span>پس از بررسی مقصد اعلام می‌شود</span>
        </div>
        <p>
          موجودی سفارش تا {preview.reservationHours} ساعت رزرو می‌شود. وضعیت را
          از صفحهٔ سفارش‌ها پیگیری کنید.
        </p>
      </aside>
    </div>
  );
}
