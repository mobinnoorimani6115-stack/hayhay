"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
export function ReceiptUpload({ orderId }: { orderId: string }) {
  const router = useRouter(),
    attempt = useRef("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget),
      file = form.get("receipt");
    if (!(file instanceof File) || !file.size) {
      setError("تصویر رسید را انتخاب کنید.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("حداکثر حجم رسید ۵ مگابایت است.");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("فقط JPG، PNG یا WebP انتخاب کنید.");
      return;
    }
    attempt.current ||= crypto.randomUUID();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/${orderId}/receipts`, {
        method: "POST",
        headers: { "Idempotency-Key": attempt.current },
        body: form,
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error?.message ?? "ارسال رسید انجام نشد.");
        return;
      }
      router.refresh();
    } catch {
      setError("ارتباط قطع شد؛ با همین فایل دوباره امتحان کنید.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="checkout-form receipt-upload"
      onSubmit={submit}
      aria-labelledby="receipt-upload-title"
    >
      <h3 id="receipt-upload-title">آپلود رسید واریزی</h3>
      <label htmlFor="receipt-file">
        تصویر رسید واریزی
        <input
          id="receipt-file"
          name="receipt"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          disabled={busy}
          onChange={() => {
            attempt.current = "";
            setError("");
          }}
          aria-describedby="receipt-file-help"
        />
      </label>
      <p id="receipt-file-help" className="muted">
        عکس JPG، PNG یا WebP تا ۵ مگابایت. رسید فقط برای شما و مدیر فروشگاه قابل
        دریافت است.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button button-yellow" disabled={busy} type="submit">
        {busy ? "در حال ارسال رسید…" : "ارسال رسید برای بررسی"}
      </button>
      <p className="muted">
        ارسال رسید به معنی تأیید واریز نیست؛ وضعیت سفارش به «در انتظار بررسی»
        تغییر می‌کند.
      </p>
    </form>
  );
}
