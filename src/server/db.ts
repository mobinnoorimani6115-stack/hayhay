import "server-only";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";
import { mysqlConnectionUrl } from "./mysql-config";

const globalDb = globalThis as unknown as { prisma?: PrismaClient };

/** Lazy initialization keeps sample pages and builds independent of MySQL. */
export function getDb(): PrismaClient {
  if (globalDb.prisma) return globalDb.prisma;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString)
    throw new Error("DATABASE_URL is required for database operations.");
  const adapter = new PrismaMariaDb(mysqlConnectionUrl(connectionString));
  const prisma = new PrismaClient({ adapter });
  globalDb.prisma = prisma;
  return prisma;
}
