import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { authenticateAdmin, authenticateCustomer } from "../modules/identity";
import { checkoutLines } from "../modules/catalog";
import * as orders from "../modules/orders";
import { reserve, assertReserved, release } from "../modules/inventory";
import { orderAudit } from "../modules/audit";
import { getTransferInstructions, listReceipts } from "../modules/payments";
import { runTransaction } from "../shared/prisma-transaction";
import { ApplicationError } from "../shared/errors";
import type { TransactionContext } from "../shared/transaction-context";

const pending = [
  "AWAITING_SHIPPING_QUOTE",
  "AWAITING_CUSTOMER_CONFIRMATION",
  "AWAITING_PAYMENT",
];
const id = (value: string) => {
  if (!z.uuid().safeParse(value).success)
    throw new ApplicationError("NOT_FOUND", "سفارش پیدا نشد.");
  return value;
};
async function actor(token: string | undefined, admin: boolean) {
  const result = await (admin
    ? authenticateAdmin(token)
    : authenticateCustomer(token));
  if (!result)
    throw new ApplicationError("UNAUTHORIZED", "ابتدا وارد حساب خود شوید.");
  return result;
}
function reservationHours() {
  const hours = Number(process.env.CHECKOUT_RESERVATION_HOURS);
  if (!Number.isInteger(hours) || hours < 1 || hours > 168)
    throw new ApplicationError(
      "CONFLICT",
      "مدت رزرو سفارش هنوز توسط مدیر تنظیم نشده است.",
    );
  return hours;
}
const hash = (payload: unknown) =>
  createHash("sha256")
    .update(
      JSON.stringify(payload, (_, value) =>
        typeof value === "bigint" ? String(value) : value,
      ),
    )
    .digest("hex");
async function command(
  token: string | undefined,
  admin: boolean,
  operation: string,
  key: string | null,
  payload: unknown,
  work: (
    ctx: TransactionContext,
    actorId: string,
    now: Date,
  ) => Promise<string>,
) {
  const who = await actor(token, admin);
  if (!key || !/^[A-Za-z0-9_-]{8,64}$/.test(key))
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "کلید تکرارپذیری درخواست معتبر نیست.",
    );
  const orderId = await runTransaction(async (ctx) => {
    const previous = await orders.claimCommand(
      ctx,
      who.id,
      operation,
      key,
      hash(payload),
    );
    if (previous) return previous;
    const result = await work(ctx, who.id, new Date());
    await orders.finishCommand(ctx, who.id, operation, key, result);
    return result;
  });
  const result = await orders.readOwned(orderId, who.id, admin);
  if (!result) throw new ApplicationError("NOT_FOUND", "سفارش پیدا نشد.");
  return result;
}
async function expireOneOrder(orderId: string) {
  return runTransaction(async (ctx) => {
    const { order } = await orders.lockOrder(ctx, orderId);
    if (
      !pending.includes(order.status) ||
      !order.expiresAt ||
      new Date(order.expiresAt) > new Date()
    )
      return false;
    await release(ctx, order.id, true);
    await orders.close(ctx, order.id, "EXPIRED");
    await orderAudit(ctx, null, "ORDER_EXPIRED", order.id);
    return true;
  });
}
export async function expireOrders() {
  const candidates = await orders.expiredIds(new Date());
  let count = 0;
  for (const candidate of candidates)
    if (await expireOneOrder(candidate.id)) count++;
  return count;
}
export async function previewCheckout(
  token: string | undefined,
  input: unknown,
) {
  await actor(token, false);
  await expireOrders();
  const items = orders.parse(
    z.strictObject({ items: orders.itemsInput }),
    input,
  ).items;
  return runTransaction(async (ctx) => {
    const lines = await checkoutLines(ctx, items),
      subtotal = orders.subtotal(lines);
    return {
      subtotalToman: String(subtotal),
      reservationHours: reservationHours(),
      isTest: lines.some((l) => l.isTest),
      items: lines.map((line) => ({
        sku: line.sku,
        name: line.productName,
        quantity: line.quantity,
        unit: line.unit,
        unitPriceToman: String(line.priceToman),
        totalToman: String(line.priceToman * BigInt(line.quantity)),
      })),
    };
  });
}
export async function placeOrder(
  token: string | undefined,
  input: unknown,
  key: string | null,
) {
  const parsed = orders.parse(orders.orderInput, input);
  await actor(token, false);
  await expireOrders();
  return command(
    token,
    false,
    "place-order",
    key,
    parsed,
    async (ctx, actorId, now) => {
      const expiresAt = new Date(now.getTime() + reservationHours() * 3600_000);
      const orderId = await orders.createDraft(
        ctx,
        actorId,
        parsed.address,
        expiresAt,
      );
      const lines = await checkoutLines(ctx, parsed.items),
        subtotal = orders.subtotal(lines);
      if (subtotal !== parsed.expectedSubtotalToman)
        throw new ApplicationError(
          "CONFLICT",
          "قیمت تغییر کرده است؛ مبلغ سبد را دوباره دریافت کنید.",
        );
      await orders.saveLines(ctx, orderId, lines, subtotal);
      await reserve(ctx, orderId, lines, expiresAt);
      await orderAudit(ctx, actorId, "ORDER_PLACED", orderId);
      return orderId;
    },
  );
}
export async function quoteShipping(
  token: string | undefined,
  orderId: string,
  input: unknown,
  key: string | null,
) {
  id(orderId);
  const parsed = orders.parse(orders.quoteInput, input);
  return command(
    token,
    true,
    "quote-shipping",
    key,
    { orderId, ...parsed },
    async (ctx, actorId, now) => {
      const { order } = await orders.lockOrder(ctx, orderId);
      orders.assertDeadline(order.expiresAt, now);
      if (
        !["AWAITING_SHIPPING_QUOTE", "AWAITING_CUSTOMER_CONFIRMATION"].includes(
          order.status,
        ) ||
        order.quoteVersion !== parsed.version
      )
        throw new ApplicationError(
          "CONFLICT",
          "وضعیت یا نسخهٔ سفارش تغییر کرده است.",
        );
      await assertReserved(ctx, orderId, now);
      const total = BigInt(order.subtotalToman) + parsed.shippingToman;
      if (total > 9_000_000_000_000_000n)
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "مبلغ خارج از محدوده است.",
        );
      await orders.quote(
        ctx,
        orderId,
        parsed.shippingToman,
        total,
        order.expiresAt!,
      );
      await orderAudit(ctx, actorId, "SHIPPING_QUOTED", orderId);
      return orderId;
    },
  );
}
export async function confirmOrder(
  token: string | undefined,
  orderId: string,
  input: unknown,
  key: string | null,
) {
  id(orderId);
  const parsed = orders.parse(orders.confirmationInput, input);
  return command(
    token,
    false,
    "confirm-order",
    key,
    { orderId, ...parsed },
    async (ctx, actorId, now) => {
      const { order, userId } = await orders.lockOrder(ctx, orderId);
      if (userId !== actorId)
        throw new ApplicationError("NOT_FOUND", "سفارش پیدا نشد.");
      orders.assertDeadline(order.expiresAt, now);
      if (
        order.status !== "AWAITING_CUSTOMER_CONFIRMATION" ||
        order.quoteVersion !== parsed.version ||
        order.totalToman === null
      )
        throw new ApplicationError(
          "CONFLICT",
          "پیشنهاد جدید را بازبینی و دوباره تأیید کنید.",
        );
      await assertReserved(ctx, orderId, now);
      await orders.confirm(ctx, orderId, now);
      await orderAudit(ctx, actorId, "ORDER_CONFIRMED", orderId);
      return orderId;
    },
  );
}
export async function cancelOrder(
  token: string | undefined,
  orderId: string,
  input: unknown,
  key: string | null,
) {
  id(orderId);
  const parsed = orders.parse(orders.cancelInput, input);
  return command(
    token,
    true,
    "cancel-order",
    key,
    { orderId, ...parsed },
    async (ctx, actorId) => {
      const { order } = await orders.lockOrder(ctx, orderId);
      if (!pending.includes(order.status))
        throw new ApplicationError("CONFLICT", "این سفارش قابل لغو نیست.");
      await release(ctx, orderId, false);
      await orders.close(ctx, orderId, "CANCELLED", parsed.reason);
      await orderAudit(ctx, actorId, "ORDER_CANCELLED", orderId);
      return orderId;
    },
  );
}
export async function readOrder(
  token: string | undefined,
  orderId: string,
  admin = false,
) {
  const who = await actor(token, admin);
  id(orderId);
  await expireOrders();
  let order = await orders.readOwned(orderId, who.id, admin);
  if (!order) throw new ApplicationError("NOT_FOUND", "سفارش پیدا نشد.");
  if (
    pending.includes(order.status) &&
    order.expiresAt &&
    new Date(order.expiresAt) <= new Date()
  ) {
    await expireOneOrder(order.id);
    order = (await orders.readOwned(orderId, who.id, admin))!;
  }
  return {
    order,
    receipts: await listReceipts(orderId),
    transfer:
      !admin && order.status === "AWAITING_PAYMENT"
        ? getTransferInstructions()
        : null,
  };
}
export async function listOrders(token: string | undefined, admin = false) {
  const who = await actor(token, admin);
  await expireOrders();
  return orders.listOwned(who.id, admin);
}
