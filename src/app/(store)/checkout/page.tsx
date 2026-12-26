import { CheckoutForm } from "@/features/checkout/client";
import { requireCustomer } from "@/server/customer-session";
export const metadata = { title: "ثبت سفارش" };
export default async function Page() {
  await requireCustomer();
  return (
    <div className="container page-space">
      <div className="page-heading">
        <h1>ثبت سفارش</h1>
        <p>نشانی را تکمیل کنید تا هزینهٔ حمل اعلام شود.</p>
      </div>
      <CheckoutForm />
    </div>
  );
}
