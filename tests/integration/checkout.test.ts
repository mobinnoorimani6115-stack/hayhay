import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import test, { after } from "node:test";
import { getDb } from "../../src/server/db";
import { approveReceipt } from "../../src/server/workflows/receipt-approval";
import { listNotifications } from "../../src/server/modules/notifications";
import sharp from "sharp";
import { mkdtemp, readdir, rmdir, utimes } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  submitReceipt,
  downloadReceipt,
} from "../../src/server/workflows/receipts";
import {
  removeReceiptFile,
  prepareReceipt,
  reconcileReceiptFiles,
} from "../../src/server/modules/payments";
import {
  placeOrder,
  quoteShipping,
  confirmOrder,
  cancelOrder,
  readOrder,
  expireOrders,
} from "../../src/server/workflows/checkout";
const db = getDb();
after(() => db.$disconnect());
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const address = {
  recipient: "Temporary test recipient",
  phone: "09000000001",
  province: "Test province",
  city: "Test city",
  street: "Temporary test address",
  postalCode: "1234567890",
};
async function fixture() {
  const namespace = randomUUID(),
    customers: string[] = [],
    tokens: string[] = [];
  for (let i = 0; i < 2; i++) {
    const user = await db.user.create({
      data: {
        fullName: "Temporary checkout test",
        mobile: `09${String(Number.parseInt(randomBytes(6).toString("hex"), 16) % 1_000_000_000).padStart(9, "0")}`,
        passwordHash: "test-unused-hash",
      },
    });
    customers.push(user.id);
    const token = randomBytes(32).toString("base64url");
    tokens.push(token);
    await db.session.create({
      data: {
        userId: user.id,
        tokenHash: sha(token),
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
  }
  let admin = await db.user.findFirst({ where: { role: "ADMIN" } });
  const createdAdmin = !admin;
  admin ??= await db.user.create({
    data: {
      fullName: "Temporary admin",
      mobile: "09000000000",
      passwordHash: "test-unused",
      role: "ADMIN",
    },
  });
  const adminToken = randomBytes(32).toString("base64url");
  await db.session.create({
    data: {
      userId: admin.id,
      tokenHash: sha(adminToken),
      expiresAt: new Date(Date.now() + 3600_000),
    },
  });
  const category = await db.category.create({
    data: { name: "Temporary checkout category", slug: namespace },
  });
  const product = await db.product.create({
    data: {
      name: "Temporary test pipe",
      slug: namespace,
      description: "Temporary checkout product",
      categoryId: category.id,
      type: "PIPE",
      isTest: true,
    },
  });
  const variant = await db.productVariant.create({
    data: {
      productId: product.id,
      sku: "TEST-" + namespace.toUpperCase(),
      diameterMm: 110,
      unit: "pipe",
      priceToman: 100n,
    },
  });
  await db.inventory.create({ data: { variantId: variant.id, onHand: 10 } });
  const input = {
    address,
    items: [{ sku: variant.sku, quantity: 10 }],
    expectedSubtotalToman: "1000",
  };
  return {
    tokens,
    adminToken,
    variant,
    input,
    async cleanup() {
      const rows = await db.order.findMany({
          where: { userId: { in: customers } },
          select: { id: true },
        }),
        ids = rows.map((r) => r.id);
      const receiptFiles = await db.payment.findMany({
        where: { orderId: { in: ids } },
        select: { receiptStorageKey: true },
      });
      await db.$transaction(async (tx) => {
        await tx.auditLog.deleteMany({ where: { entityId: { in: ids } } });
        await tx.idempotencyRecord.deleteMany({
          where: {
            OR: [{ actorId: { in: customers } }, { orderId: { in: ids } }],
          },
        });
        await tx.inventoryReservation.deleteMany({
          where: { orderId: { in: ids } },
        });
        await tx.orderItem.deleteMany({ where: { orderId: { in: ids } } });
        await tx.payment.deleteMany({ where: { orderId: { in: ids } } });
        await tx.notification.deleteMany({ where: { orderId: { in: ids } } });
        await tx.order.deleteMany({ where: { id: { in: ids } } });
        await tx.session.deleteMany({ where: { tokenHash: sha(adminToken) } });
        await tx.user.deleteMany({ where: { id: { in: customers } } });
        await tx.inventory.deleteMany({ where: { variantId: variant.id } });
        await tx.productVariant.delete({ where: { id: variant.id } });
        await tx.product.delete({ where: { id: product.id } });
        await tx.category.delete({ where: { id: category.id } });
        if (createdAdmin) await tx.user.delete({ where: { id: admin!.id } });
      });
      for (const file of receiptFiles)
        await removeReceiptFile(file.receiptStorageKey);
    },
  };
}
test("committed checkout is idempotent, owned, quoted by admin and confirmed before transfer details", async () => {
  const f = await fixture();
  try {
    const key = randomUUID(),
      order = await placeOrder(f.tokens[0], f.input, key);
    assert.equal(order.status, "AWAITING_SHIPPING_QUOTE");
    assert.equal((await readOrder(f.tokens[0], order.id)).transfer, null);
    assert.equal((await placeOrder(f.tokens[0], f.input, key)).id, order.id);
    await assert.rejects(
      placeOrder(
        f.tokens[0],
        { ...f.input, expectedSubtotalToman: "999" },
        key,
      ),
    );
    await assert.rejects(readOrder(f.tokens[1], order.id));
    await assert.rejects(
      quoteShipping(
        f.tokens[0],
        order.id,
        { shippingToman: "0", version: 0 },
        randomUUID(),
      ),
    );
    await quoteShipping(
      f.adminToken,
      order.id,
      { shippingToman: "0", version: 0 },
      randomUUID(),
    );
    await quoteShipping(
      f.adminToken,
      order.id,
      { shippingToman: "50", version: 1 },
      randomUUID(),
    );
    await assert.rejects(
      confirmOrder(f.tokens[0], order.id, { version: 1 }, randomUUID()),
    );
    await assert.rejects(
      confirmOrder(f.tokens[1], order.id, { version: 2 }, randomUUID()),
    );
    const confirmKey = randomUUID();
    const confirmed = await confirmOrder(
      f.tokens[0],
      order.id,
      { version: 2 },
      confirmKey,
    );
    assert.equal(confirmed.totalToman, "1050");
    assert.equal(confirmed.status, "AWAITING_PAYMENT");
    assert.equal(
      (await confirmOrder(f.tokens[0], order.id, { version: 2 }, confirmKey))
        .status,
      "AWAITING_PAYMENT",
    );
    assert.ok((await readOrder(f.tokens[0], order.id)).transfer !== null);
    const cancelKey = randomUUID();
    await cancelOrder(
      f.adminToken,
      order.id,
      { reason: "Temporary test cleanup" },
      cancelKey,
    );
    await cancelOrder(
      f.adminToken,
      order.id,
      { reason: "Temporary test cleanup" },
      cancelKey,
    );
    assert.equal(
      (
        await db.inventory.findUniqueOrThrow({
          where: { variantId: f.variant.id },
        })
      ).reserved,
      0,
    );
  } finally {
    await f.cleanup();
  }
});

async function awaitingReview(f: Awaited<ReturnType<typeof fixture>>) {
  const order = await placeOrder(f.tokens[0], f.input, randomUUID());
  await quoteShipping(
    f.adminToken,
    order.id,
    { shippingToman: "0", version: 0 },
    randomUUID(),
  );
  await confirmOrder(f.tokens[0], order.id, { version: 1 }, randomUUID());
  const bytes = await sharp({
    create: { width: 16, height: 16, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const receipt = await submitReceipt(
    f.tokens[0],
    order.id,
    randomUUID(),
    async () => ({ bytes, mimeType: "image/png" }),
  );
  return { order, receipt };
}

test("admin receipt approval consumes stock once, survives competing commands and sends only the owner one durable message", async () => {
  const f = await fixture();
  try {
    const { order, receipt } = await awaitingReview(f);
    const key = randomUUID();
    await assert.rejects(
      approveReceipt(undefined, order.id, { receiptId: receipt.id }, key),
    );
    await assert.rejects(
      approveReceipt(f.tokens[0], order.id, { receiptId: receipt.id }, key),
    );
    await assert.rejects(
      approveReceipt(
        f.adminToken,
        order.id,
        { receiptId: randomUUID() },
        randomUUID(),
      ),
    );
    await assert.rejects(
      approveReceipt(
        f.adminToken,
        order.id,
        { receiptId: receipt.id, amount: "1" },
        randomUUID(),
      ),
    );
    // Review freezes active reservations; a human can review after the original payment deadline.
    await db.inventoryReservation.updateMany({
      where: { orderId: order.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const results = await Promise.all(
      [key, randomUUID()].map((k) =>
        approveReceipt(f.adminToken, order.id, { receiptId: receipt.id }, k),
      ),
    );
    assert.ok(results.every((result) => result?.status === "PAID"));
    await approveReceipt(
      f.adminToken,
      order.id,
      { receiptId: receipt.id },
      key,
    );
    await assert.rejects(
      approveReceipt(f.adminToken, order.id, { receiptId: randomUUID() }, key),
    );
    const stock = await db.inventory.findUniqueOrThrow({
      where: { variantId: f.variant.id },
    });
    assert.equal(stock.onHand, 0);
    assert.equal(stock.reserved, 0);
    const payment = await db.payment.findUniqueOrThrow({
      where: { id: receipt.id },
    });
    assert.equal(payment.status, "APPROVED");
    assert.ok(payment.reviewedById);
    assert.ok(payment.reviewedAt);
    assert.equal(
      (
        await db.inventoryReservation.findFirstOrThrow({
          where: { orderId: order.id },
        })
      ).status,
      "CONSUMED",
    );
    const messages = await listNotifications(f.tokens[0]);
    assert.equal(messages.length, 1);
    assert.equal(messages[0].orderId, order.id);
    assert.match(messages[0].message, /تأیید شد/);
    assert.deepEqual(await listNotifications(f.tokens[1]), []);
    await assert.rejects(listNotifications(undefined));
    assert.equal(
      await db.auditLog.count({
        where: { entityId: order.id, action: "RECEIPT_APPROVED" },
      }),
      1,
    );
    await assert.rejects(
      db.payment.create({
        data: {
          orderId: order.id,
          amountToman: 1000n,
          receiptStorageKey: "unused.webp",
          receiptMimeType: "image/webp",
          receiptSizeBytes: 100,
          status: "APPROVED",
          reviewedById: payment.reviewedById,
          reviewedAt: new Date(),
        },
      }),
    );
    await db.session.deleteMany({ where: { tokenHash: sha(f.adminToken) } });
    await assert.rejects(
      approveReceipt(f.adminToken, order.id, { receiptId: receipt.id }, key),
    );
  } finally {
    await f.cleanup();
  }
});

test("failed receipt approval rolls back payment, stock, order, audit and idempotency", async () => {
  const f = await fixture();
  try {
    const { order, receipt } = await awaitingReview(f);
    await db.payment.update({
      where: { id: receipt.id },
      data: { amountToman: 999n },
    });
    await assert.rejects(
      approveReceipt(
        f.adminToken,
        order.id,
        { receiptId: receipt.id },
        randomUUID(),
      ),
    );
    await db.payment.update({
      where: { id: receipt.id },
      data: { amountToman: 1000n },
    });
    const owner = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { userId: true },
    });
    // Inject a late persistence conflict after inventory/payment/order updates to prove rollback.
    await db.notification.create({
      data: {
        userId: owner.userId,
        orderId: order.id,
        message: "Temporary conflict fixture",
      },
    });
    const key = randomUUID();
    await assert.rejects(
      approveReceipt(f.adminToken, order.id, { receiptId: receipt.id }, key),
    );
    assert.equal(
      (await db.order.findUniqueOrThrow({ where: { id: order.id } })).status,
      "PAYMENT_UNDER_REVIEW",
    );
    assert.equal(
      (await db.payment.findUniqueOrThrow({ where: { id: receipt.id } }))
        .status,
      "PENDING",
    );
    const stock = await db.inventory.findUniqueOrThrow({
      where: { variantId: f.variant.id },
    });
    assert.equal(stock.onHand, 10);
    assert.equal(stock.reserved, 10);
    assert.equal(
      await db.idempotencyRecord.count({
        where: { operation: "approve-receipt", key },
      }),
      0,
    );
    assert.equal(
      await db.auditLog.count({
        where: { action: "RECEIPT_APPROVED", entityId: order.id },
      }),
      0,
    );
    await db.notification.deleteMany({ where: { orderId: order.id } });
    assert.equal(
      (
        await approveReceipt(
          f.adminToken,
          order.id,
          { receiptId: receipt.id },
          key,
        )
      )?.status,
      "PAID",
    );
  } finally {
    await f.cleanup();
  }
});

test("receipt upload re-encodes privately, enforces ownership and persists only one pending payment", async () => {
  const f = await fixture(),
    previousRoot = process.env.RECEIPT_STORAGE_DIR;
  const root = await mkdtemp(path.join(os.tmpdir(), "naypolika-receipt-"));
  process.env.RECEIPT_STORAGE_DIR = root;
  try {
    const order = await placeOrder(f.tokens[0], f.input, randomUUID());
    const bytes = await sharp({
      create: { width: 32, height: 32, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    let parsed = false;
    await assert.rejects(
      submitReceipt(f.tokens[1], order.id, randomUUID(), async () => {
        parsed = true;
        return { bytes, mimeType: "image/png" };
      }),
    );
    assert.equal(parsed, false);
    await assert.rejects(
      submitReceipt(f.tokens[0], order.id, randomUUID(), async () => ({
        bytes,
        mimeType: "image/png",
      })),
    );
    await quoteShipping(
      f.adminToken,
      order.id,
      { shippingToman: "0", version: 0 },
      randomUUID(),
    );
    await confirmOrder(f.tokens[0], order.id, { version: 1 }, randomUUID());
    const key = randomUUID();
    const parallel = await Promise.all(
      [0, 1].map(() =>
        submitReceipt(f.tokens[0], order.id, key, async () => ({
          bytes,
          mimeType: "image/png",
        })),
      ),
    );
    const receipt = parallel[0];
    assert.equal(parallel[1].id, receipt.id);
    assert.equal(receipt.status, "PENDING");
    assert.equal(
      (
        await submitReceipt(f.tokens[0], order.id, key, async () => ({
          bytes,
          mimeType: "image/png",
        }))
      ).id,
      receipt.id,
    );
    assert.equal(
      (
        await submitReceipt(
          f.tokens[0],
          order.id,
          key.toUpperCase(),
          async () => ({ bytes, mimeType: "image/png" }),
        )
      ).id,
      receipt.id,
    );
    assert.equal(await db.payment.count({ where: { orderId: order.id } }), 1);
    assert.equal((await readdir(root)).length, 1);
    const attached = (await readdir(root))[0];
    const orphan = await prepareReceipt({ bytes, mimeType: "image/png" });
    const old = new Date(Date.now() - 48 * 3600_000);
    await utimes(path.join(root, attached), old, old);
    await utimes(path.join(root, orphan.key), old, old);
    assert.equal(await reconcileReceiptFiles(true), 1);
    assert.equal((await readdir(root)).length, 1);
    assert.equal(
      (await readOrder(f.tokens[0], order.id)).order.status,
      "PAYMENT_UNDER_REVIEW",
    );
    assert.equal(
      (
        await db.inventory.findUniqueOrThrow({
          where: { variantId: f.variant.id },
        })
      ).reserved,
      10,
    );
    const file = await downloadReceipt(
      f.tokens[0],
      undefined,
      order.id,
      receipt.id,
    );
    assert.equal(file.mimeType, "image/webp");
    assert.equal((await sharp(file.bytes).metadata()).format, "webp");
    assert.ok(
      (await downloadReceipt(undefined, f.adminToken, order.id, receipt.id))
        .bytes.length > 0,
    );
    await assert.rejects(
      downloadReceipt(f.tokens[1], undefined, order.id, receipt.id),
    );
    await assert.rejects(
      submitReceipt(f.tokens[0], order.id, randomUUID(), async () => ({
        bytes,
        mimeType: "image/png",
      })),
    );
  } finally {
    await f.cleanup();
    await rmdir(root);
    if (previousRoot === undefined) delete process.env.RECEIPT_STORAGE_DIR;
    else process.env.RECEIPT_STORAGE_DIR = previousRoot;
  }
});

test("invalid receipt decoding and expiry during processing leave no payment or stored file", async () => {
  const f = await fixture(),
    previousRoot = process.env.RECEIPT_STORAGE_DIR;
  const root = await mkdtemp(path.join(os.tmpdir(), "naypolika-receipt-"));
  process.env.RECEIPT_STORAGE_DIR = root;
  try {
    const order = await placeOrder(f.tokens[0], f.input, randomUUID());
    await quoteShipping(
      f.adminToken,
      order.id,
      { shippingToman: "0", version: 0 },
      randomUUID(),
    );
    await confirmOrder(f.tokens[0], order.id, { version: 1 }, randomUUID());
    await assert.rejects(
      submitReceipt(f.tokens[0], order.id, randomUUID(), async () => ({
        bytes: new Uint8Array([255, 216, 255, 1]),
        mimeType: "image/jpeg",
      })),
    );
    const bytes = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    await assert.rejects(
      submitReceipt(f.tokens[0], order.id, randomUUID(), async () => {
        await db.order.update({
          where: { id: order.id },
          data: { reservationExpiresAt: new Date(Date.now() - 1000) },
        });
        return { bytes, mimeType: "image/png" };
      }),
    );
    assert.equal(await db.payment.count({ where: { orderId: order.id } }), 0);
    assert.equal((await readdir(root)).length, 0);
  } finally {
    await f.cleanup();
    await rmdir(root);
    if (previousRoot === undefined) delete process.env.RECEIPT_STORAGE_DIR;
    else process.env.RECEIPT_STORAGE_DIR = previousRoot;
  }
});
test("two connections competing for the last stock create exactly one order", async () => {
  const f = await fixture();
  try {
    const results = await Promise.allSettled(
      f.tokens.map((token) => placeOrder(token, f.input, randomUUID())),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(
      (
        await db.inventory.findUniqueOrThrow({
          where: { variantId: f.variant.id },
        })
      ).reserved,
      10,
    );
    const winner = results.find(
      (r) => r.status === "fulfilled",
    ) as PromiseFulfilledResult<Awaited<ReturnType<typeof placeOrder>>>;
    await db.order.update({
      where: { id: winner.value.id },
      data: { reservationExpiresAt: new Date(Date.now() - 1000) },
    });
    await db.inventoryReservation.updateMany({
      where: { orderId: winner.value.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await Promise.all([expireOrders(), expireOrders()]);
    assert.equal(
      (
        await db.inventory.findUniqueOrThrow({
          where: { variantId: f.variant.id },
        })
      ).reserved,
      0,
    );
    assert.equal(
      (await db.order.findUniqueOrThrow({ where: { id: winner.value.id } }))
        .status,
      "EXPIRED",
    );
    await expireOrders();
    assert.equal(
      (
        await db.inventory.findUniqueOrThrow({
          where: { variantId: f.variant.id },
        })
      ).reserved,
      0,
    );
  } finally {
    await f.cleanup();
  }
});
test("invalid quantity and failed price preconditions leave no order or reservation", async () => {
  const f = await fixture();
  try {
    await assert.rejects(
      placeOrder(
        f.tokens[0],
        { ...f.input, items: [{ sku: f.variant.sku, quantity: 9 }] },
        randomUUID(),
      ),
    );
    await assert.rejects(
      placeOrder(
        f.tokens[0],
        { ...f.input, expectedSubtotalToman: "1" },
        randomUUID(),
      ),
    );
    assert.equal(
      (
        await db.inventory.findUniqueOrThrow({
          where: { variantId: f.variant.id },
        })
      ).reserved,
      0,
    );
    assert.equal(
      await db.inventoryReservation.count({
        where: { variantId: f.variant.id },
      }),
      0,
    );
  } finally {
    await f.cleanup();
  }
});
