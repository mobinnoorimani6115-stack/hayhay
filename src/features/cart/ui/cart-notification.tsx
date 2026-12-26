"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, X } from "lucide-react";

export function CartNotification({
  notification,
  onDismiss,
}: {
  notification: { productName: string } | null;
  onDismiss: () => void;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = popup.current;
    if (!notification) {
      element?.hidePopover();
      return;
    }
    // A manual popover stays above the quick-purchase popover without stealing focus.
    element?.showPopover();
    const timeout = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(timeout);
  }, [notification, onDismiss]);

  return (
    <div ref={popup} popover="manual" className="cart-notification">
      <CheckCircle2 size={21} aria-hidden="true" />
      <span role="status" aria-live="polite" aria-atomic="true">
        {notification && `${notification.productName} به سبد خرید اضافه شد.`}
      </span>
      <button
        type="button"
        className="icon-button"
        aria-label="بستن اعلان سبد خرید"
        onClick={onDismiss}
      >
        <X size={17} />
      </button>
    </div>
  );
}
