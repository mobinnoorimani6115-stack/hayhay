import Link from "next/link";
import type { CustomerProfileDTO } from "@/server/modules/identity/contracts";
import { CustomerLogout } from "../ui/customer-logout";
import { AccountNotifications } from "../ui/account-notifications";
import type { NotificationDTO } from "@/server/modules/notifications/contracts";
import type { OrderDTO } from "@/server/modules/orders/contracts";
import { orderLabels } from "@/features/checkout";

export function CustomerAccountScreen({
  profile,
  continueTo,
  notifications,
  orders,
}: {
  profile: CustomerProfileDTO;
  continueTo: string | null;
  notifications: NotificationDTO[];
  orders: OrderDTO[];
}) {
  return (
    <div className="container page-space account-page">
      <div className="page-heading">
        <span className="section-kicker">حساب من</span>
        <h1>حساب کاربری</h1>
        <p>{profile.fullName}، خوش آمدید.</p>
      </div>
      <div className="account-grid">
        <section className="account-card" aria-labelledby="profile-heading">
          <h2 id="profile-heading">اطلاعات شخصی</h2>
          <p className="muted">اطلاعات ثبت‌نام شما ذخیره شده است.</p>
          <dl className="account-details">
            <div>
              <dt>نام و نام خانوادگی</dt>
              <dd data-testid="profile-name">{profile.fullName}</dd>
            </div>
            <div>
              <dt>شماره موبایل</dt>
              <dd>
                <bdi data-testid="profile-mobile">{profile.mobile}</bdi>
              </dd>
            </div>
            <div>
              <dt>تاریخ عضویت</dt>
              <dd>
                <time dateTime={profile.createdAt}>
                  {new Date(profile.createdAt).toLocaleDateString("fa-IR", {
                    timeZone: "Asia/Tehran",
                  })}
                </time>
              </dd>
            </div>
          </dl>
        </section>
        <aside
          className="account-card account-actions"
          aria-label="دسترسی‌های حساب"
        >
          <h2>خرید و سفارش‌ها</h2>
          <p className="muted">
            سفارش‌های خود را پیگیری کنید یا خریدتان را ادامه دهید.
          </p>
          {continueTo && continueTo !== "/account" && (
            <Link href={continueTo} className="button button-yellow">
              {continueTo === "/checkout"
                ? "ادامهٔ ثبت سفارش"
                : "ادامهٔ مسیر قبلی"}
            </Link>
          )}
          <Link href="/orders" className="button button-dark">
            سفارش‌های من
          </Link>
          <Link href="/products" className="text-link">
            مشاهدهٔ محصولات
          </Link>
          <CustomerLogout />
        </aside>
      </div>
      <AccountNotifications initial={notifications} />
      <section
        className="account-card account-orders"
        aria-labelledby="account-orders-heading"
      >
        <h2 id="account-orders-heading">وضعیت سفارش‌های من</h2>
        {!orders.length ? (
          <p className="muted">هنوز سفارشی ثبت نکرده‌اید.</p>
        ) : (
          <ul>
            {orders.map((order) => (
              <li key={order.id}>
                <Link className="text-link" href={`/orders/${order.id}`}>
                  سفارش شمارهٔ{" "}
                  {new Intl.NumberFormat("fa-IR").format(order.number)}
                </Link>
                <p>{orderLabels[order.status] ?? order.status}</p>
                {order.status === "PAID" && (
                  <strong className="order-confirmed-label">
                    این سفارش شما تأیید شده است.
                  </strong>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
