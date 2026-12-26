"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function CustomerLogout() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout failed");
      router.replace("/login");
      router.refresh();
    } catch {
      setError("خروج انجام نشد؛ دوباره امتحان کنید.");
      setBusy(false);
    }
  }
  return (
    <div>
      <button className="button button-white" onClick={logout} disabled={busy}>
        {busy ? "در حال خروج…" : "خروج از حساب"}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
