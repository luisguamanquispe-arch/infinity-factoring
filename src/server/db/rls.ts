import { Prisma, type PrismaClient } from "@generated/prisma/client";
import { assertAppRole, getAppPrisma } from "@/server/db/client";

import type { SessionScope } from "@/modules/identity/types";

export type Db = Prisma.TransactionClient | PrismaClient;

export type RlsContext = {
  realm: "PLATFORM" | "ORGANIZATION" | "CLIENT" | "AUTH";
  organizationId: string | null;
  userId: string | null;
  sessionScope: SessionScope;
  purpose?:
    | "request"
    | "create_session"
    | "login_failure"
    | "password_reset"
    | "password_reset_consume"
    | "change_password";
};

export async function withRls<T>(context: RlsContext, fn: (db: Db) => Promise<T>): Promise<T> {
  await assertAppRole();
  return getAppPrisma().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.realm', ${context.realm}, true)`;
    await tx.$executeRaw`SELECT set_config('app.organization_id', ${context.organizationId ?? ""}, true)`;
    await tx.$executeRaw`SELECT set_config('app.user_id', ${context.userId ?? ""}, true)`;
    await tx.$executeRaw`SELECT set_config('app.session_scope', ${context.sessionScope}, true)`;
    await tx.$executeRaw`SELECT set_config('app.auth_purpose', ${context.purpose ?? "request"}, true)`;
    return fn(tx);
  });
}
