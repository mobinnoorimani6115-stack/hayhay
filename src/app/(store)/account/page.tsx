import { cookies } from "next/headers";
import { requireCustomer } from "@/server/customer-session";
import {
  CUSTOMER_COOKIE,
  readCustomerProfile,
} from "@/server/modules/identity";
import { CustomerAccountScreen } from "@/features/auth/server/account";
import { customerReturnPath } from "@/features/auth";
import { listNotifications } from "@/server/modules/notifications";
import { listOrders } from "@/server/workflows/checkout";

export const metadata = { title: "حساب کاربری" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  await requireCustomer("/account");
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  const [profile, notifications, orders] = await Promise.all([
    readCustomerProfile(token),
    listNotifications(token),
    listOrders(token),
  ]);
  const continueTo = customerReturnPath((await searchParams).next);
  return (
    <CustomerAccountScreen
      profile={profile}
      continueTo={continueTo}
      notifications={notifications}
      orders={orders}
    />
  );
}
