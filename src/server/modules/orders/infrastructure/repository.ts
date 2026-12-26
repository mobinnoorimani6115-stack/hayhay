import "server-only";
import { getDb } from "../../../db";
import { transactionDb } from "../../../shared/prisma-transaction";
import type { TransactionContext } from "../../../shared/transaction-context";
import { ApplicationError } from "../../../shared/errors";
import type { Prisma } from "@/generated/prisma/client";
import type { CheckoutLine, DeliveryAddress, OrderDTO } from "../contracts";
const select = {
  id: true,
  number: true,
  userId: true,
  status: true,
  isTest: true,
  subtotalToman: true,
  shippingToman: true,
  totalToman: true,
  quoteVersion: true,
  reservationExpiresAt: true,
  createdAt: true,
  cancellationReason: true,
  addressSnapshot: true,
  items: {
    select: {
      quantity: true,
      unitPriceToman: true,
      totalToman: true,
      productSnapshot: true,
    },
  },
} satisfies Prisma.OrderSelect;
type Row = Prisma.OrderGetPayload<{ select: typeof select }>;
function dto(row: Row): OrderDTO {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    isTest: row.isTest,
    subtotalToman: String(row.subtotalToman),
    shippingToman:
      row.shippingToman === null ? null : String(row.shippingToman),
    totalToman: row.totalToman === null ? null : String(row.totalToman),
    quoteVersion: row.quoteVersion,
    expiresAt: row.reservationExpiresAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    cancellationReason: row.cancellationReason,
    address: row.addressSnapshot as unknown as DeliveryAddress,
    items: row.items.map((item) => {
      const snapshot = item.productSnapshot as {
        sku: string;
        name: string;
        unit: string;
      };
      return {
        sku: snapshot.sku,
        name: snapshot.name,
        unit: snapshot.unit,
        quantity: item.quantity,
        unitPriceToman: String(item.unitPriceToman),
        totalToman: String(item.totalToman),
      };
    }),
  };
}
export async function claimCommand(
  ctx: TransactionContext,
  actorId: string,
  operation: string,
  key: string,
  payloadHash: string,
) {
  const db = transactionDb(ctx);
  await db.$executeRaw`INSERT INTO IdempotencyRecord (actorId,operation,\`key\`,payloadHash) VALUES (${actorId},${operation},${key},${payloadHash}) ON DUPLICATE KEY UPDATE actorId=actorId`;
  const record = await db.idempotencyRecord.findUniqueOrThrow({
    where: { actorId_operation_key: { actorId, operation, key } },
  });
  if (record.payloadHash !== payloadHash)
    throw new ApplicationError(
      "CONFLICT",
      "این کلید قبلاً برای درخواست دیگری استفاده شده است.",
    );
  return record.orderId;
}
export async function finishCommand(
  ctx: TransactionContext,
  actorId: string,
  operation: string,
  key: string,
  orderId: string,
) {
  await transactionDb(ctx).idempotencyRecord.update({
    where: { actorId_operation_key: { actorId, operation, key } },
    data: { orderId },
  });
}
export async function lockOrder(ctx: TransactionContext, id: string) {
  const db = transactionDb(ctx);
  await db.$queryRaw`SELECT id FROM \`Order\` WHERE id=${id} FOR UPDATE`;
  const row = await db.order.findUnique({ where: { id }, select });
  if (!row) throw new ApplicationError("NOT_FOUND", "سفارش پیدا نشد.");
  return { order: dto(row), userId: row.userId };
}
export async function createDraft(
  ctx: TransactionContext,
  userId: string,
  address: DeliveryAddress,
  expiresAt: Date,
) {
  const row = await transactionDb(ctx).order.create({
    data: {
      userId,
      addressSnapshot: { ...address },
      subtotalToman: 0n,
      reservationExpiresAt: expiresAt,
    },
    select: { id: true },
  });
  return row.id;
}
export async function saveLines(
  ctx: TransactionContext,
  id: string,
  lines: CheckoutLine[],
  subtotalToman: bigint,
) {
  const db = transactionDb(ctx);
  await db.order.update({
    where: { id },
    data: { subtotalToman, isTest: lines.some((l) => l.isTest) },
  });
  await db.orderItem.createMany({
    data: lines.map((line) => ({
      orderId: id,
      variantId: line.variantId,
      quantity: line.quantity,
      unitPriceToman: line.priceToman,
      totalToman: line.priceToman * BigInt(line.quantity),
      productSnapshot: {
        sku: line.sku,
        name: line.productName,
        unit: line.unit,
        diameterMm: line.diameterMm,
        thicknessMm: line.thicknessMm,
      },
    })),
  });
}
export async function quote(
  ctx: TransactionContext,
  id: string,
  shippingToman: bigint,
  totalToman: bigint,
  expiresAt: string,
) {
  await transactionDb(ctx).order.update({
    where: { id },
    data: {
      shippingToman,
      totalToman,
      quoteVersion: { increment: 1 },
      quoteExpiresAt: new Date(expiresAt),
      status: "AWAITING_CUSTOMER_CONFIRMATION",
    },
  });
}
export async function confirm(ctx: TransactionContext, id: string, now: Date) {
  await transactionDb(ctx).order.update({
    where: { id },
    data: { customerConfirmedAt: now, status: "AWAITING_PAYMENT" },
  });
}
export async function markReceiptSubmitted(
  ctx: TransactionContext,
  id: string,
) {
  await transactionDb(ctx).order.update({
    where: { id },
    data: { status: "PAYMENT_UNDER_REVIEW" },
  });
}
export async function markPaid(ctx: TransactionContext, id: string) {
  const result = await transactionDb(ctx).order.updateMany({
    where: { id, status: "PAYMENT_UNDER_REVIEW" },
    data: { status: "PAID", reservationExpiresAt: null },
  });
  if (result.count !== 1)
    throw new ApplicationError("CONFLICT", "وضعیت سفارش تغییر کرده است.");
}
export async function reservationLines(
  ctx: TransactionContext,
  orderId: string,
) {
  return transactionDb(ctx).orderItem.findMany({
    where: { orderId },
    select: { variantId: true, quantity: true },
    orderBy: { variantId: "asc" },
  });
}
export async function close(
  ctx: TransactionContext,
  id: string,
  status: "EXPIRED" | "CANCELLED",
  reason?: string,
) {
  await transactionDb(ctx).order.update({
    where: { id },
    data: { status, cancellationReason: reason },
  });
}
export async function readOwned(
  id: string,
  actorId: string,
  admin: boolean,
): Promise<OrderDTO | null> {
  const row = await getDb().order.findFirst({
    where: { id, ...(admin ? {} : { userId: actorId }) },
    select,
  });
  return row ? dto(row) : null;
}
export async function listOwned(actorId: string, admin: boolean) {
  const rows = await getDb().order.findMany({
    where: admin ? {} : { userId: actorId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select,
  });
  return rows.map(dto);
}
export async function expiredIds(now: Date) {
  return getDb().order.findMany({
    where: {
      status: {
        in: [
          "AWAITING_SHIPPING_QUOTE",
          "AWAITING_CUSTOMER_CONFIRMATION",
          "AWAITING_PAYMENT",
        ],
      },
      reservationExpiresAt: { lte: now },
    },
    select: { id: true },
    take: 50,
    orderBy: { reservationExpiresAt: "asc" },
  });
}
