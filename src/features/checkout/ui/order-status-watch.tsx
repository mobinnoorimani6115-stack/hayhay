"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function OrderStatusWatch({ orderId }: { orderId: string }) {
  const router = useRouter();
  useEffect(() => {
    let active = true;
    let busy = false;
    const controller = new AbortController();
    async function refresh() {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const response = await fetch(`/api/orders/${orderId}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 401) {
          if (active) router.refresh();
          return;
        }
        if (!response.ok) return;
        const result = await response.json();
        if (active && result.data?.order?.status !== "PAYMENT_UNDER_REVIEW")
          router.refresh();
      } catch {
        /* A temporary network failure is retried on the next visible interval. */
      } finally {
        busy = false;
      }
    }
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [orderId, router]);
  return null;
}
