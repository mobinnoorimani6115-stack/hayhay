import { cookies } from "next/headers";
import { ADMIN_COOKIE } from "@/server/modules/identity";
import { requireAdmin } from "@/server/admin-session";
import { listOrders } from "@/server/workflows/checkout";
import { OrdersList } from "@/features/checkout/server";
export default async function Page() {
  await requireAdmin();
  const orders = await listOrders(
    (await cookies()).get(ADMIN_COOKIE)?.value,
    true,
  );
  return <OrdersList orders={orders} admin />;
}
