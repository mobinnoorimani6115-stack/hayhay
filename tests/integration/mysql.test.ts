import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID, randomInt } from "node:crypto";
import test, { after } from "node:test";
import { readdirSync } from "node:fs";
import { getDb } from "../../src/server/db";
import type { Prisma } from "../../src/generated/prisma/client";

const db = getDb();
after(() => db.$disconnect());

async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
) {
  const rollback = new Error("Rollback integration test data");
  await assert.rejects(
    db.$transaction(
      async (tx) => {
        await work(tx);
        throw rollback;
      },
      { timeout: 30_000 },
    ),
    (error: unknown) => error === rollback,
  );
}

function userData() {
  return {
    fullName: "آزمون موقت دیتابیس",
    mobile: `09${randomInt(1_000_000_000).toString().padStart(9, "0")}`,
    passwordHash: "integration-test-placeholder",
  };
}

async function catalog(tx: Prisma.TransactionClient) {
  const category = await tx.category.create({
    data: { name: "آزمون", slug: randomUUID() },
  });
  const product = await tx.product.create({
    data: {
      name: "لوله آزمایشی 🧪",
      slug: randomUUID(),
      description: "توضیح طولانی ".repeat(100),
      type: "PIPE",
      categoryId: category.id,
      images: ["/test/image.webp"],
    },
  });
  return { category, product };
}

test("MySQL is reachable through the application Prisma client with all committed migrations applied", async () => {
  const rows = await db.$queryRaw<
    { name: string; timezone: string }[]
  >`SELECT DATABASE() AS name, @@session.time_zone AS timezone`;
  assert.equal(rows[0].name, "naypolika");
  assert.equal(rows[0].timezone, "+00:00");
  const migrations = await db.$queryRaw<
    { name: string }[]
  >`SELECT migration_name AS name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  const expected = readdirSync("prisma/migrations", { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(
    migrations.map((migration) => migration.name).sort(),
    expected,
  );
});

test("UUID, Persian/emoji text, long descriptions, JSON, BigInt and UTC dates round-trip", async () => {
  await rolledBack(async (tx) => {
    const { product } = await catalog(tx);
    const when = new Date("2026-11-25T10:20:30.123Z");
    const variant = await tx.productVariant.create({
      data: {
        productId: product.id,
        sku: randomUUID(),
        diameterMm: "110.25",
        unit: "شاخه",
        priceToman: 9_007_199_254_740_993n,
        updatedAt: when,
      },
    });
    const loaded = await tx.productVariant.findUniqueOrThrow({
      where: { id: variant.id },
      include: { product: true },
    });
    assert.equal(loaded.priceToman, 9_007_199_254_740_993n);
    assert.equal(loaded.diameterMm.toString(), "110.25");
    assert.equal(loaded.updatedAt.toISOString(), when.toISOString());
    assert.match(loaded.id, /^[0-9a-f-]{36}$/);
    assert.equal(loaded.product.name, "لوله آزمایشی 🧪");
    assert.ok(loaded.product.description.length > 191);
    assert.deepEqual(loaded.product.images, ["/test/image.webp"]);
  });
});

test("functional indexes allow many customers and only one admin and default address per user", async () => {
  await rolledBack(async (tx) => {
    const customer = await tx.user.create({ data: userData() });
    await tx.user.create({ data: userData() });
    if (!(await tx.user.findFirst({ where: { role: "ADMIN" } }))) {
      await tx.user.create({ data: { ...userData(), role: "ADMIN" } });
    }
    await assert.rejects(
      tx.user.create({ data: { ...userData(), role: "ADMIN" } }),
    );
    const address = {
      userId: customer.id,
      title: "آزمون",
      recipient: "آزمون",
      phone: customer.mobile,
      province: "آزمون",
      city: "آزمون",
      street: "آزمون",
      postalCode: "0000000000",
    };
    await tx.address.create({ data: { ...address, isDefault: true } });
    await tx.address.create({ data: { ...address, isDefault: false } });
    await assert.rejects(
      tx.address.create({ data: { ...address, isDefault: true } }),
    );
  });
});

test("database CHECK constraints reject excess reservations, malformed image arrays and invalid payment reviews", async () => {
  await rolledBack(async (tx) => {
    const { product } = await catalog(tx);
    const variant = await tx.productVariant.create({
      data: {
        productId: product.id,
        sku: randomUUID(),
        diameterMm: 110,
        unit: "شاخه",
        priceToman: 1n,
      },
    });
    await assert.rejects(
      tx.inventory.create({
        data: { variantId: variant.id, onHand: 1, reserved: 2 },
      }),
    );
    await assert.rejects(
      tx.product.update({
        where: { id: product.id },
        data: { images: { invalid: true } },
      }),
    );
    const customer = await tx.user.create({ data: userData() });
    const order = await tx.order.create({
      data: { userId: customer.id, addressSnapshot: {}, subtotalToman: 1n },
    });
    const receipt = {
      orderId: order.id,
      amountToman: 1n,
      receiptStorageKey: "test-only",
      receiptMimeType: "image/png",
      receiptSizeBytes: 10,
    };
    await tx.payment.create({ data: receipt });
    await assert.rejects(
      tx.payment.create({ data: { ...receipt, status: "APPROVED" } }),
    );
    await assert.rejects(
      tx.payment.create({ data: { ...receipt, receiptSizeBytes: 5_242_881 } }),
    );
    await assert.rejects(
      tx.order.update({
        where: { id: order.id },
        data: { shippingToman: 10n, totalToman: 999n },
      }),
    );
  });
});
