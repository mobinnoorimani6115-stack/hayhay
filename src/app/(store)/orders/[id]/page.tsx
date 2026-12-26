import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { CUSTOMER_COOKIE } from "@/server/modules/identity";
import { requireCustomer } from "@/server/customer-session";
import { readOrder } from "@/server/workflows/checkout";
import { ApplicationError } from "@/server/shared/errors";
import { OrderScreen } from "@/features/checkout/server";
export const metadata = { title: "پیگیری سفارش" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireCustomer();
  const detail = await readOrder(
    (await cookies()).get(CUSTOMER_COOKIE)?.value,
    (await params).id,
  ).catch((error: unknown) => {
    if (error instanceof ApplicationError && error.code === "NOT_FOUND")
      notFound();
    throw error;
  });
  return (
    <div className="container page-space">
      <OrderScreen {...detail} />
    </div>
  );
}
