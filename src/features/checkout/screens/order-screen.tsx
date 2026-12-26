import Link from "next/link";
import type {
  OrderDTO,
  TransferInstructions,
} from "@/server/modules/orders/contracts";
import { orderLabels, orderMoney } from "../index";
import { OrderActions, CopyCard } from "../ui/order-actions";
import type { ReceiptDTO } from "@/server/modules/payments/contracts";
import { ReceiptUpload } from "../ui/receipt-upload";
import { ReceiptApproval } from "../ui/receipt-approval";
import { OrderStatusWatch } from "../ui/order-status-watch";
export function OrderScreen({
  order,
  transfer,
  admin = false,
  receipts = [],
}: {
  order: OrderDTO;
  transfer: TransferInstructions | null;
  admin?: boolean;
  receipts?: ReceiptDTO[];
}) {
  return (
    <div className="order-page">
      <div className="page-heading">
        <span className="section-kicker">پیگیری سفارش</span>
        <h1>
          سفارش شمارهٔ {new Intl.NumberFormat("fa-IR").format(order.number)}
        </h1>
        <p className="order-status">
          {orderLabels[order.status] ?? order.status}
        </p>
      </div>
      {!admin && order.status === "PAYMENT_UNDER_REVIEW" && (
        <OrderStatusWatch orderId={order.id} />
      )}
      {order.status === "PAID" && (
        <div className="notice order-approved" role="status">
          {admin
            ? "رسید واریزی و سفارش تأیید شده‌اند. پیام تأیید در حساب مشتری ثبت شد."
            : "سفارش شما تأیید شد. رسید واریزی توسط مدیر تأیید شده است."}
        </div>
      )}
      <ol className="checkout-steps" aria-label="مراحل سفارش">
        <li>ثبت سفارش</li>
        <li>اعلام حمل مدیر</li>
        <li>تأیید مشتری</li>
        <li>کارت‌به‌کارت</li>
      </ol>
      <div className="checkout-grid">
        <section className="admin-panel">
          <h2>اقلام سفارش</h2>
          <div className="order-items">
            {order.items.map((item) => (
              <div key={item.sku}>
                <span>
                  {item.name} · {item.quantity} {item.unit}
                </span>
                <strong>{orderMoney(item.totalToman)}</strong>
              </div>
            ))}
          </div>
          <h2>گیرنده و نشانی</h2>
          <p>
            {order.address.recipient} · <bdi>{order.address.phone}</bdi>
          </p>
          <p>
            {order.address.province}، {order.address.city}،{" "}
            {order.address.street}
          </p>
          <p>
            کد پستی: <bdi>{order.address.postalCode}</bdi>
          </p>
          {order.expiresAt && (
            <p className="muted">
              مهلت رزرو و پرداخت:{" "}
              {new Date(order.expiresAt).toLocaleString("fa-IR", {
                timeZone: "Asia/Tehran",
              })}
            </p>
          )}
          {order.cancellationReason && (
            <p>دلیل لغو: {order.cancellationReason}</p>
          )}
        </section>
        <aside className="cart-summary">
          <h2>مبلغ سفارش</h2>
          <div>
            <span>محصولات</span>
            <strong>{orderMoney(order.subtotalToman)}</strong>
          </div>
          <div>
            <span>حمل</span>
            <strong>
              {order.shippingToman === null
                ? "در انتظار اعلام"
                : orderMoney(order.shippingToman)}
            </strong>
          </div>
          <div>
            <span>مبلغ نهایی</span>
            <strong>
              {order.totalToman === null
                ? "هنوز مشخص نشده"
                : orderMoney(order.totalToman)}
            </strong>
          </div>
          {order.status === "AWAITING_SHIPPING_QUOTE" && (
            <p>
              سفارش ثبت شده است. پس از تعیین هزینهٔ حمل توسط مدیر، مبلغ نهایی را
              در همین صفحه تأیید کنید.
            </p>
          )}
          <OrderActions order={order} admin={admin} />
        </aside>
      </div>
      {!admin && order.status === "AWAITING_PAYMENT" && (
        <section
          className="admin-panel payment-instructions"
          aria-labelledby="transfer-title"
        >
          <h2 id="transfer-title">اطلاعات کارت‌به‌کارت</h2>
          {transfer?.configured ? (
            <>
              <p>
                مبلغ: <strong>{orderMoney(order.totalToman!)}</strong>
              </p>
              <p>به نام: {transfer.holder}</p>
              <p className="transfer-card" dir="ltr">
                {transfer.cardNumber!.match(/.{1,4}/g)!.join(" ")}
              </p>
              <CopyCard number={transfer.cardNumber!} />
              <p>
                پس از واریز، تصویر رسید را از فرم زیر ارسال کنید. ارسال رسید به
                معنی تأیید واریز نیست.
              </p>
            </>
          ) : (
            <p role="status">
              اطلاعات کارت هنوز توسط فروشگاه تنظیم نشده است. تا نمایش شمارهٔ کارت
              معتبر، وجهی واریز نکنید.
            </p>
          )}
          <ReceiptUpload orderId={order.id} />
        </section>
      )}
      {receipts.length > 0 && (
        <section
          className="admin-panel receipt-list"
          aria-labelledby="receipts-title"
        >
          <h2 id="receipts-title">رسیدهای واریزی</h2>
          {order.status === "PAYMENT_UNDER_REVIEW" && (
            <p role="status">رسید شما دریافت شد و در انتظار بررسی مدیر است.</p>
          )}
          <ul>
            {receipts.map((receipt) => (
              <li key={receipt.id}>
                <span>
                  {new Date(receipt.createdAt).toLocaleString("fa-IR", {
                    timeZone: "Asia/Tehran",
                  })}{" "}
                  ·{" "}
                  {receipt.status === "PENDING"
                    ? "در انتظار بررسی"
                    : receipt.status === "APPROVED"
                      ? "تأییدشده"
                      : "ردشده"}
                </span>
                <a className="text-link" href={receipt.downloadUrl}>
                  دریافت تصویر رسید
                </a>
                {receipt.rejectionReason && <p>{receipt.rejectionReason}</p>}
                {admin &&
                  order.status === "PAYMENT_UNDER_REVIEW" &&
                  receipt.status === "PENDING" && (
                    <ReceiptApproval
                      orderId={order.id}
                      receiptId={receipt.id}
                    />
                  )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Link className="text-link" href={admin ? "/admin/orders" : "/orders"}>
        بازگشت به سفارش‌ها
      </Link>
    </div>
  );
}
export function OrdersList({
  orders,
  admin = false,
}: {
  orders: OrderDTO[];
  admin?: boolean;
}) {
  return (
    <>
      <div className="page-heading">
        <h1>{admin ? "مدیریت سفارش‌ها" : "سفارش‌های من"}</h1>
        <p>برای مشاهدهٔ مبلغ، وضعیت و اطلاعات پرداخت، سفارش را باز کنید.</p>
      </div>
      <section className="admin-panel">
        {!orders.length ? (
          <p>هنوز سفارشی ثبت نشده است.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>شماره</th>
                  <th>وضعیت</th>
                  <th>محصولات</th>
                  <th>مبلغ نهایی</th>
                  <th>پیگیری</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.number}</td>
                    <td>{orderLabels[order.status] ?? order.status}</td>
                    <td>{orderMoney(order.subtotalToman)}</td>
                    <td>
                      {order.totalToman === null
                        ? "در انتظار حمل"
                        : orderMoney(order.totalToman)}
                    </td>
                    <td>
                      <Link
                        className="text-link"
                        href={`${admin ? "/admin" : ""}/orders/${order.id}`}
                      >
                        مشاهدهٔ سفارش
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
