import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@generated/prisma/client";

export function createAdminPrisma(): PrismaClient {
  if (process.env.INFINITY_ALLOW_ADMIN_DB !== "1") {
    throw new Error("La conexión de migración no está habilitada en este proceso.");
  }
  const connectionString = process.env.DATABASE_URL_MIGRATE;
  if (!connectionString) {
    throw new Error("DATABASE_URL_MIGRATE no está configurado.");
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}
