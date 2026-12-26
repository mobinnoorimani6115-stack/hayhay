import { cookies } from "next/headers";
import { CUSTOMER_COOKIE } from "@/server/modules/identity";
import { requireCustomer } from "@/server/customer-session";
import { listOrders } from "@/server/workflows/checkout";
import { OrdersList } from "@/features/checkout/server";
export const metadata = { title: "سفارش‌های من" };
export default async function Page() {
  await requireCustomer("/orders");
  const orders = await listOrders(
    (await cookies()).get(CUSTOMER_COOKIE)?.value,
  );
  return (
    <div className="container page-space">
      <OrdersList orders={orders} />
    </div>
  );
}
