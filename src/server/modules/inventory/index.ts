import "server-only";
import { transactionDb } from "../../shared/prisma-transaction";
import type { TransactionContext } from "../../shared/transaction-context";
import { ApplicationError } from "../../shared/errors";
interface ReservationLine {
  variantId: string;
  quantity: number;
}
async function lockStocks(ctx: TransactionContext, lines: ReservationLine[]) {
  const db = transactionDb(ctx);
  const sorted = [...lines].sort((a, b) =>
    a.variantId.localeCompare(b.variantId),
  );
  for (const line of sorted)
    await db.$queryRaw`SELECT id FROM Inventory WHERE variantId=${line.variantId} FOR UPDATE`;
  return sorted;
}
export async function reserve(
  ctx: TransactionContext,
  orderId: string,
  lines: ReservationLine[],
  expiresAt: Date,
) {
  const db = transactionDb(ctx);
  for (const line of await lockStocks(ctx, lines)) {
    const stock = await db.inventory.findUnique({
      where: { variantId: line.variantId },
    });
    if (!stock || stock.onHand - stock.reserved < line.quantity)
      throw new ApplicationError(
        "CONFLICT",
        "موجودی کافی نیست؛ تعدادها را بازبینی کنید.",
      );
    await db.inventory.update({
      where: { id: stock.id },
      data: { reserved: { increment: line.quantity } },
    });
  }
  await db.inventoryReservation.createMany({
    data: lines.map((line) => ({
      variantId: line.variantId,
      quantity: line.quantity,
      orderId,
      expiresAt,
    })),
  });
}
export async function assertReserved(
  ctx: TransactionContext,
  orderId: string,
  now: Date,
) {
  const db = transactionDb(ctx),
    lines = await db.inventoryReservation.findMany({ where: { orderId } });
  await lockStocks(ctx, lines);
  await db.$queryRaw`SELECT id FROM InventoryReservation WHERE orderId=${orderId} ORDER BY variantId FOR UPDATE`;
  if (
    !lines.length ||
    lines.some((l) => l.status !== "ACTIVE" || l.expiresAt <= now)
  )
    throw new ApplicationError("CONFLICT", "رزرو سفارش معتبر نیست.");
  for (const line of lines) {
    const stock = await db.inventory.findUnique({
      where: { variantId: line.variantId },
    });
    if (!stock || stock.reserved < line.quantity)
      throw new ApplicationError(
        "DATA_INTEGRITY_ERROR",
        "موجودی رزرو معتبر نیست.",
      );
  }
}
export async function release(
  ctx: TransactionContext,
  orderId: string,
  expired: boolean,
) {
  const db = transactionDb(ctx),
    lines = await db.inventoryReservation.findMany({
      where: { orderId, status: "ACTIVE" },
    });
  await lockStocks(ctx, lines);
  await db.$queryRaw`SELECT id FROM InventoryReservation WHERE orderId=${orderId} ORDER BY variantId FOR UPDATE`;
  for (const line of lines) {
    const changed = await db.inventory.updateMany({
      where: { variantId: line.variantId, reserved: { gte: line.quantity } },
      data: { reserved: { decrement: line.quantity } },
    });
    if (changed.count !== 1)
      throw new ApplicationError(
        "DATA_INTEGRITY_ERROR",
        "موجودی ناسازگار است.",
      );
    await db.inventoryReservation.update({
      where: { id: line.id },
      data: { status: expired ? "EXPIRED" : "RELEASED" },
    });
  }
}

/** Review keeps reservations held; approval may happen after the original payment deadline. */
export async function consume(
  ctx: TransactionContext,
  orderId: string,
  expected: ReservationLine[],
) {
  const db = transactionDb(ctx);
  const lines = await db.inventoryReservation.findMany({
    where: { orderId },
    orderBy: { variantId: "asc" },
  });
  await lockStocks(ctx, lines);
  await db.$queryRaw`SELECT id FROM InventoryReservation WHERE orderId=${orderId} ORDER BY variantId FOR UPDATE`;
  const quantities = new Map(
    expected.map((line) => [line.variantId, line.quantity]),
  );
  if (
    !lines.length ||
    lines.length !== quantities.size ||
    expected.length !== quantities.size ||
    lines.some(
      (line) =>
        line.status !== "ACTIVE" ||
        quantities.get(line.variantId) !== line.quantity,
    )
  )
    throw new ApplicationError(
      "DATA_INTEGRITY_ERROR",
      "رزروهای سفارش برای تأیید معتبر نیستند.",
    );
  for (const line of lines) {
    const changed = await db.inventory.updateMany({
      where: {
        variantId: line.variantId,
        reserved: { gte: line.quantity },
        onHand: { gte: line.quantity },
      },
      data: {
        reserved: { decrement: line.quantity },
        onHand: { decrement: line.quantity },
      },
    });
    if (changed.count !== 1)
      throw new ApplicationError(
        "DATA_INTEGRITY_ERROR",
        "موجودی رزروشده ناسازگار است.",
      );
    await db.inventoryReservation.update({
      where: { id: line.id },
      data: { status: "CONSUMED" },
    });
  }
}
