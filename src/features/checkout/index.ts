export function orderMoney(value: string) {
  return new Intl.NumberFormat("fa-IR").format(BigInt(value)) + " تومان";
}
export const orderLabels: Record<string, string> = {
  AWAITING_SHIPPING_QUOTE: "در انتظار اعلام هزینهٔ حمل",
  AWAITING_CUSTOMER_CONFIRMATION: "نیازمند تأیید مبلغ توسط شما",
  AWAITING_PAYMENT: "آمادهٔ کارت‌به‌کارت",
  PAYMENT_UNDER_REVIEW: "رسید دریافت شد؛ در انتظار بررسی مدیر",
  PAID: "تأییدشده؛ پرداخت تأیید شد",
  CANCELLED: "لغوشده",
  EXPIRED: "مهلت سفارش تمام شده",
};
