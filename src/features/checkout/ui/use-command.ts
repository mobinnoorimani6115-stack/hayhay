"use client";
import { useRef, useState } from "react";
export function useCommand() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const attempt = useRef({ signature: "", key: "" });
  async function execute<T>(url: string, payload: unknown): Promise<T | null> {
    if (busy) return null;
    const body = JSON.stringify(payload),
      signature = url + body;
    if (attempt.current.signature !== signature)
      attempt.current = { signature, key: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": attempt.current.key,
        },
        body,
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error?.message ?? "درخواست انجام نشد.");
        return null;
      }
      return result.data as T;
    } catch {
      setError("ارتباط قطع شد؛ دوباره با همین اطلاعات تلاش کنید.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, execute };
}
