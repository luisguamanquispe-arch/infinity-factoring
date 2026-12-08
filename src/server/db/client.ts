import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@generated/prisma/client";

let appClient: PrismaClient | null = null;
let roleChecked = false;

export function getAppPrisma(): PrismaClient {
  if (!appClient) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL no está configurado.");
    }
    appClient = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
  }
  return appClient;
}

export async function assertAppRole(): Promise<void> {
  if (roleChecked) return;
  const rows = await getAppPrisma().$queryRaw<
    { rolname: string; rolsuper: boolean; rolbypassrls: boolean }[]
  >`SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
  const role = rows[0];
  if (!role || role.rolsuper || role.rolbypassrls || role.rolname !== "infinity_app") {
    throw new Error("La conexión de la aplicación debe usar el rol infinity_app, sin privilegios para omitir RLS.");
  }
  roleChecked = true;
}

export async function disconnectAppPrisma(): Promise<void> {
  if (appClient) {
    await appClient.$disconnect();
    appClient = null;
    roleChecked = false;
  }
}
