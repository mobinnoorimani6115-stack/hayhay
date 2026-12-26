import "dotenv/config";
import { getDb } from "../../src/server/db";
import { removeReceiptFile } from "../../src/server/modules/payments";
const db = getDb();
async function cleanup() {
  const fullName = process.env.CHECKOUT_TEST_NAME;
  if (!fullName?.startsWith("Checkout browser test "))
    throw new Error("Missing exact test scope.");
  const user = await db.user.findFirst({
    where: { fullName, role: "CUSTOMER" },
  });
  if (!user) return;
  const rows = await db.order.findMany({
    where: { userId: user.id },
    select: { id: true, isTest: true },
  });
  if (rows.some((row) => !row.isTest))
    throw new Error("Refusing to clean a non-test order.");
  const ids = rows.map((row) => row.id);
  const receiptFiles = await db.payment.findMany({
    where: { orderId: { in: ids } },
    select: { receiptStorageKey: true },
  });
  await db.$transaction(async (tx) => {
    const reservations = await tx.inventoryReservation.findMany({
      where: { orderId: { in: ids }, status: { in: ["ACTIVE", "CONSUMED"] } },
      orderBy: { variantId: "asc" },
    });
    for (const row of reservations)
      await tx.inventory.update({
        where: { variantId: row.variantId },
        data:
          row.status === "CONSUMED"
            ? { onHand: { increment: row.quantity } }
            : { reserved: { decrement: row.quantity } },
      });
    await tx.auditLog.deleteMany({
      where: { entityId: { in: ids }, entity: "Order" },
    });
    await tx.idempotencyRecord.deleteMany({
      where: { OR: [{ actorId: user.id }, { orderId: { in: ids } }] },
    });
    await tx.inventoryReservation.deleteMany({
      where: { orderId: { in: ids } },
    });
    await tx.orderItem.deleteMany({ where: { orderId: { in: ids } } });
    await tx.payment.deleteMany({ where: { orderId: { in: ids } } });
    await tx.notification.deleteMany({ where: { orderId: { in: ids } } });
    await tx.order.deleteMany({ where: { id: { in: ids } } });
    await tx.user.delete({ where: { id: user.id } });
  });
  for (const file of receiptFiles)
    await removeReceiptFile(file.receiptStorageKey);
}
cleanup()
  .catch(() => {
    console.error("Browser test fixture cleanup failed.");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
