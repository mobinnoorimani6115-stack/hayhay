import "server-only";
import { authenticateCustomer } from "../identity";
import { getDb } from "../../db";
import { transactionDb } from "../../shared/prisma-transaction";
import type { TransactionContext } from "../../shared/transaction-context";
import { ApplicationError } from "../../shared/errors";
import type { NotificationDTO } from "./contracts";

export async function notifyOrderConfirmed(
  ctx: TransactionContext,
  userId: string,
  orderId: string,
  number: number,
) {
  await transactionDb(ctx).notification.create({
    data: {
      userId,
      orderId,
      type: "ORDER_CONFIRMED",
      message: `سفارش شما به شمارهٔ ${new Intl.NumberFormat("fa-IR").format(number)} تأیید شد. رسید واریزی توسط مدیر تأیید شده است.`,
    },
  });
}

export async function listNotifications(
  token: string | undefined,
): Promise<NotificationDTO[]> {
  const actor = await authenticateCustomer(token);
  if (!actor)
    throw new ApplicationError("UNAUTHORIZED", "ابتدا وارد حساب خود شوید.");
  const rows = await getDb().notification.findMany({
    where: { userId: actor.id, order: { userId: actor.id } },
    select: { id: true, orderId: true, message: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  });
  return rows.map((row) => ({
    id: row.id,
    orderId: row.orderId,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
  }));
}
