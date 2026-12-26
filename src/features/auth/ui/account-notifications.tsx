"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { NotificationDTO } from "@/server/modules/notifications/contracts";

export function AccountNotifications({
  initial,
}: {
  initial: NotificationDTO[];
}) {
  const [notifications, setNotifications] = useState(initial);
  const known = useRef(new Set(initial.map((item) => item.id)));
  const router = useRouter();
  useEffect(() => {
    let active = true;
    let busy = false;
    const controller = new AbortController();
    async function refresh() {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const response = await fetch("/api/account/notifications", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 401) {
          if (active) router.refresh();
          return;
        }
        if (!response.ok) return;
        const result = await response.json();
        if (!active || !Array.isArray(result.data)) return;
        const next: NotificationDTO[] = result.data;
        const added = next.some((item) => !known.current.has(item.id));
        known.current = new Set(next.map((item) => item.id));
        setNotifications(next);
        if (added) router.refresh();
      } catch {
        /* Keep saved messages visible during temporary connection failures. */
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
  }, [router]);
  return (
    <section
      className="account-card account-messages"
      aria-labelledby="messages-heading"
    >
      <h2 id="messages-heading">پیام‌های من</h2>
      <div aria-live="polite" aria-atomic="false">
        {!notifications.length ? (
          <p className="muted">هنوز پیامی ندارید.</p>
        ) : (
          <ul>
            {notifications.map((notification) => (
              <li key={notification.id}>
                <p>{notification.message}</p>
                <time dateTime={notification.createdAt}>
                  {new Date(notification.createdAt).toLocaleString("fa-IR", {
                    timeZone: "Asia/Tehran",
                  })}
                </time>
                <Link
                  className="text-link"
                  href={`/orders/${notification.orderId}`}
                >
                  مشاهدهٔ سفارش تأییدشده
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
