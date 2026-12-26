import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "../db";
import type { TransactionContext } from "./transaction-context";

const transactions = new WeakMap<
  TransactionContext,
  Prisma.TransactionClient
>();
export function transactionDb(context: TransactionContext) {
  const db = transactions.get(context);
  if (!db) throw new Error("Transaction context is no longer active.");
  return db;
}

export function isTransactionConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as {
    code?: string;
    meta?: {
      code?: string;
      driverAdapterError?: { cause?: { originalCode?: string } };
    };
  };
  return (
    candidate.code === "P2034" ||
    ["1213", "1205"].includes(
      String(
        candidate.meta?.code ??
          candidate.meta?.driverAdapterError?.cause?.originalCode,
      ),
    )
  );
}

export async function runTransaction<T>(
  work: (context: TransactionContext) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await getDb().$transaction(
        async (db) => {
          const context: TransactionContext = { contextId: Symbol("checkout") };
          transactions.set(context, db);
          try {
            return await work(context);
          } finally {
            transactions.delete(context);
          }
        },
        { isolationLevel: "ReadCommitted", timeout: 15_000, maxWait: 10_000 },
      );
    } catch (error) {
      if (attempt >= 2 || !isTransactionConflict(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}
