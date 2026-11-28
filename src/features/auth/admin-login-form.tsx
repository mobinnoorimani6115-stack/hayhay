"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function AdminLoginForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: form.get("mobile"),
          password: form.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error?.message ?? "ورود انجام نشد.");
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="admin-login-form">
      <label htmlFor="admin-mobile">شماره موبایل مدیر</label>
      <input
        id="admin-mobile"
        name="mobile"
        type="tel"
        inputMode="tel"
        autoComplete="username"
        dir="ltr"
        placeholder="09xxxxxxxxx"
        required
        maxLength={11}
      />
      <label htmlFor="admin-password">رمز عبور</label>
      <input
        id="admin-password"
        name="password"
        type="password"
        autoComplete="current-password"
        dir="ltr"
        required
        maxLength={128}
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button button-yellow" type="submit" disabled={busy}>
        {busy ? "در حال ورود…" : "ورود به پنل مدیریت"}
      </button>
      <p className="muted">ورود فقط برای حساب مدیر فروشگاه فعال است.</p>
    </form>
  );
}
