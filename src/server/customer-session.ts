import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { CUSTOMER_COOKIE, authenticateCustomer } from "./modules/identity";
export const getCustomerActor = cache(async () =>
  authenticateCustomer((await cookies()).get(CUSTOMER_COOKIE)?.value),
);
export async function requireCustomer(
  next: "/checkout" | "/account" | "/orders" = "/checkout",
) {
  const actor = await getCustomerActor();
  if (!actor) redirect(`/login?next=${encodeURIComponent(next)}`);
  return actor;
}
