"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { customerDestination } from "../model/navigation";
export function LoginForm() {
  const router = useRouter();
  const [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const mobile = String(form.get("mobile") ?? "").replace(/[۰-۹٠-٩]/g, (d) =>
      String(d.charCodeAt(0) - (d <= "٩" ? 1632 : 1776)),
    );
    if (!/^09\d{9}$/.test(mobile)) {
      setError("شماره موبایل معتبر نیست.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const payload = {
        mobile,
        password: String(form.get("password") ?? ""),
        ...(register ? { fullName: String(form.get("fullName") ?? "") } : {}),
      };
      const response = await fetch(
        "/api/auth/" + (register ? "register" : "login"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(result.error?.message ?? "ورود انجام نشد.");
        return;
      }
      const requested = new URLSearchParams(window.location.search).get("next");
      router.replace(customerDestination(register, requested));
      router.refresh();
    } catch {
      setError("ارتباط با سرور برقرار نشد؛ دوباره امتحان کنید.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="login-form">
      <div className="auth-tabs">
        <button
          type="button"
          className={!register ? "active" : ""}
          onClick={() => {
            setRegister(false);
            setError("");
          }}
        >
          ورود
        </button>
        <button
          type="button"
          className={register ? "active" : ""}
          onClick={() => {
            setRegister(true);
            setError("");
          }}
        >
          ثبت‌نام
        </button>
      </div>
      {register && (
        <label>
          نام و نام خانوادگی
          <input
            name="fullName"
            required
            minLength={2}
            maxLength={100}
            autoComplete="name"
          />
        </label>
      )}
      <label htmlFor="mobile">شماره موبایل</label>
      <input
        id="mobile"
        name="mobile"
        type="tel"
        inputMode="tel"
        autoComplete="username"
        dir="ltr"
        required
        maxLength={11}
        placeholder="09xxxxxxxxx"
      />
      <label htmlFor="password">رمز عبور</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete={register ? "new-password" : "current-password"}
        dir="ltr"
        required
        minLength={register ? 12 : 1}
        maxLength={128}
      />
      {register && (
        <p className="muted">
          رمز حداقل ۱۲ نویسه باشد. تأیید موبایل با پیامک در این مرحله فعال نیست؛
          شمارهٔ خودتان را وارد کنید.
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button button-yellow" disabled={busy}>
        {busy
          ? "در حال بررسی…"
          : register
            ? "ساخت حساب و ادامه"
            : "ورود به حساب"}
      </button>
      <p className="muted">
        برای حساب مدیریت از <Link href="/admin/login">ورود مدیر</Link> استفاده
        کنید.
      </p>
    </form>
  );
}
