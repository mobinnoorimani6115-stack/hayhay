import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ADMIN_COOKIE } from "@/server/modules/identity";
import { requireAdmin } from "@/server/admin-session";
import { readOrder } from "@/server/workflows/checkout";
import { ApplicationError } from "@/server/shared/errors";
import { OrderScreen } from "@/features/checkout/server";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const detail = await readOrder(
    (await cookies()).get(ADMIN_COOKIE)?.value,
    (await params).id,
    true,
  ).catch((error: unknown) => {
    if (error instanceof ApplicationError && error.code === "NOT_FOUND")
      notFound();
    throw error;
  });
  return <OrderScreen {...detail} admin />;
}
