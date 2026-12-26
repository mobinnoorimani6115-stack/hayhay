import "server-only";
import { transactionDb } from "../../shared/prisma-transaction";
import type { TransactionContext } from "../../shared/transaction-context";
export async function orderAudit(
  ctx: TransactionContext,
  actorId: string | null,
  action: string,
  orderId: string,
) {
  if (!actorId && action !== "ORDER_EXPIRED")
    throw new Error("System actor is only allowed for expiry.");
  await transactionDb(ctx).auditLog.create({
    data: { actorId, action, entity: "Order", entityId: orderId },
  });
}
