import { OrderTable } from "../ui/order-table";

export default function AdminOrdersPage() {
  return (
    <>
      <div className="page-heading">
        <span className="section-kicker">جریان سفارش دومرحله‌ای</span>
        <h1>سفارش‌ها</h1>
        <p>برای بررسی وضعیت، جزئیات سفارش را باز کنید.</p>
      </div>
      <section className="admin-panel">
        <OrderTable />
      </section>
    </>
  );
}
