import { randomUUID } from "node:crypto";
import type { Realm } from "@generated/prisma/client";
import { writeAudit } from "@/modules/audit/writer";
import { sessionScopeFor, type PublicUser, type SessionContext } from "@/modules/identity/types";
import { getConfig } from "@/server/config";
import { hashSecret, newSecret } from "@/server/auth/cookies";
import { dummyPasswordHash, hashPassword, verifyPassword } from "@/server/auth/password";
import { assertAppRole, getAppPrisma } from "@/server/db/client";
import { withRls, type RlsContext } from "@/server/db/rls";
import { AppError } from "@/server/http/errors";

type LoginRow = {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  realm: Realm;
  status: string;
  organizationId: string | null;
  organizationStatus: string | null;
  failedLoginCount: number;
  lockedUntil: Date | null;
};

type ResolvedRow = {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  realm: Realm;
  organizationId: string | null;
  organizationName: string | null;
  branchId: string | null;
};

export type ResetDelivery = {
  send(input: { token: string }): Promise<void>;
};

const invalidCredentials = () =>
  new AppError(401, "invalid_credentials", "Correo o contraseña incorrectos.");

function actorContext(actor: SessionContext, purpose: RlsContext["purpose"] = "request"): RlsContext {
  return {
    realm: actor.realm,
    organizationId: actor.organizationId,
    userId: actor.userId,
    sessionScope: actor.sessionScope,
    purpose,
  };
}

function authContext(purpose: RlsContext["purpose"], userId: string | null = null, organizationId: string | null = null): RlsContext {
  return { realm: "AUTH", organizationId, userId, sessionScope: "self", purpose };
}

async function findLoginUser(email: string): Promise<LoginRow | null> {
  await assertAppRole();
  const rows = await getAppPrisma().$queryRaw<LoginRow[]>`SELECT * FROM app_find_user_for_login(${email})`;
  return rows[0] ?? null;
}

function canAuthenticate(row: LoginRow): boolean {
  if (row.status !== "ACTIVE") return false;
  if (row.lockedUntil && new Date(row.lockedUntil).getTime() > Date.now()) return false;
  if (row.realm === "PLATFORM") return row.organizationId === null;
  return row.organizationStatus === "ACTIVE";
}

export async function login(input: {
  email: string;
  password: string;
  ipAddress: string | null;
  userAgent: string | null;
}): Promise<{ token: string; maxAge: number; user: PublicUser }> {
  const found = await findLoginUser(input.email);
  const passwordHash = found?.passwordHash ?? (await dummyPasswordHash());
  const passwordOk = await verifyPassword(passwordHash, input.password);
  const allowed = Boolean(found && passwordOk && canAuthenticate(found));
  if (!found || !allowed) {
    const reason = !found ? "unknown_user" : !passwordOk ? "invalid_password" : found.status !== "ACTIVE" ? "inactive" : found.lockedUntil ? "locked" : "organization_inactive";
    await withRls(authContext("login_failure", found?.id ?? null, found?.organizationId ?? null), async (db) => {
      if (found && passwordOk === false && !(found.lockedUntil && new Date(found.lockedUntil).getTime() > Date.now())) {
        await db.$executeRaw`SELECT app_register_login_failure(${found.id})`;
      }
      await writeAudit(db, {
        organizationId: found?.organizationId ?? null,
        actorUserId: null,
        action: "auth.login_failed",
        entityType: "User",
        entityId: found?.id ?? null,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        newValues: { email: input.email, reason },
      });
    });
    throw invalidCredentials();
  }
  const config = getConfig();
  const token = newSecret();
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + config.SESSION_ABSOLUTE_SECONDS * 1000);
  const idleExpiresAt = new Date(Date.now() + config.SESSION_IDLE_SECONDS * 1000);
  await withRls(
    {
      realm: found.realm,
      organizationId: found.organizationId,
      userId: found.id,
      sessionScope: "self",
      purpose: "create_session",
    },
    async (db) => {
      await db.$executeRaw`SELECT app_register_login_success(${found.id})`;
      await db.$executeRaw`
        SELECT app_create_session(
          ${sessionId},
          ${found.id},
          ${hashSecret(token)},
          ${expiresAt},
          ${idleExpiresAt},
          ${input.ipAddress},
          ${input.userAgent}
        )
      `;
      await writeAudit(db, {
        organizationId: found.organizationId,
        actorUserId: found.id,
        action: "auth.login_succeeded",
        entityType: "Session",
        entityId: sessionId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        newValues: { email: found.email },
      });
    },
  );
  return {
    token,
    maxAge: config.SESSION_ABSOLUTE_SECONDS,
    user: {
      id: found.id,
      fullName: found.fullName,
      email: found.email,
      realm: found.realm,
      organizationName: null,
    },
  };
}

export async function resolveSession(rawToken: string): Promise<SessionContext | null> {
  await assertAppRole();
  const rows = await getAppPrisma().$queryRaw<ResolvedRow[]>`
    SELECT * FROM app_resolve_session(${hashSecret(rawToken)}, ${getConfig().SESSION_IDLE_SECONDS}::int)
  `;
  const row = rows[0];
  if (!row) return null;
  const links = await withRls(
    {
      realm: row.realm,
      organizationId: row.organizationId,
      userId: row.userId,
      sessionScope: "self",
    },
    (db) =>
      db.userRole.findMany({
        where: { userId: row.userId },
        include: { role: { include: { permissions: { include: { permission: true } } } } },
      }),
  );
  const permissions = [...new Set(links.flatMap((link) => link.role.permissions.map((item) => item.permission.code)))];
  return {
    sessionId: row.sessionId,
    userId: row.userId,
    email: row.email,
    fullName: row.fullName,
    realm: row.realm,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    branchId: row.branchId,
    permissions,
    sessionScope: sessionScopeFor(row.realm, permissions),
  };
}

export async function logout(rawToken: string | null, meta: { ipAddress: string | null; userAgent: string | null }): Promise<void> {
  if (!rawToken) return;
  const actor = await resolveSession(rawToken);
  if (!actor) return;
  await withRls(actorContext(actor), async (db) => {
    await db.$executeRaw`SELECT app_revoke_session(${actor.sessionId}, ${actor.userId})`;
    await writeAudit(db, {
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: "auth.logout",
      entityType: "Session",
      entityId: actor.sessionId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  });
}

export async function revokeSession(
  actor: SessionContext,
  sessionId: string,
  meta: { ipAddress: string | null; userAgent: string | null },
): Promise<void> {
  const ownsSession = sessionId === actor.sessionId;
  const canRevokeOthers =
    actor.permissions.includes("platform.sessions.revoke") ||
    actor.permissions.includes("organization.sessions.revoke") ||
    actor.permissions.includes("portal.sessions.revoke");
  if (!ownsSession && !canRevokeOthers) {
    throw new AppError(403, "forbidden", "No tiene permiso para revocar esa sesión.");
  }
  const revoked = await withRls(actorContext(actor), async (db) => {
    const rows = await db.$queryRaw<{ revoked: boolean }[]>`
      SELECT app_revoke_session(${sessionId}, ${actor.userId}) AS revoked
    `;
    const did = Boolean(rows[0]?.revoked);
    if (did) {
      await writeAudit(db, {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        action: "auth.session_revoked",
        entityType: "Session",
        entityId: sessionId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }
    return did;
  });
  if (!revoked) throw new AppError(404, "not_found", "La sesión no existe o ya fue revocada.");
}

export function deliveryFromEnv(): ResetDelivery {
  const config = getConfig();
  if (config.PASSWORD_RESET_DELIVERY === "log" && process.env.NODE_ENV !== "production") {
    return {
      async send({ token }) {
        console.info(`INFINITY password reset link (development only): ${config.APP_ORIGIN}/restablecer-contrasena?token=${token}`);
      },
    };
  }
  return { async send() {} };
}

export async function requestPasswordReset(
  input: { email: string; ipAddress: string | null; userAgent: string | null },
  delivery: ResetDelivery,
): Promise<void> {
  const found = await findLoginUser(input.email);
  if (!found || found.status !== "ACTIVE") {
    await withRls(authContext("password_reset"), async (db) => {
      await writeAudit(db, {
        organizationId: null,
        actorUserId: null,
        action: "auth.password_reset_requested",
        entityType: "User",
        entityId: found?.id ?? null,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        newValues: { email: input.email, result: found ? "inactive" : "unknown_user" },
      });
    });
    return;
  }
  const token = newSecret();
  const expiresAt = new Date(Date.now() + getConfig().PASSWORD_RESET_SECONDS * 1000);
  const created = await withRls(authContext("password_reset", found.id, found.organizationId), async (db) => {
    const rows = await db.$queryRaw<{ created: boolean }[]>`
      SELECT app_create_password_reset(
        ${randomUUID()},
        ${found.id},
        ${hashSecret(token)},
        ${expiresAt},
        ${input.ipAddress}
      ) AS created
    `;
    await writeAudit(db, {
      organizationId: found.organizationId,
      actorUserId: null,
      action: "auth.password_reset_requested",
      entityType: "User",
      entityId: found.id,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      newValues: { result: rows[0]?.created ? "issued" : "rate_limited" },
    });
    return Boolean(rows[0]?.created);
  });
  if (created) await delivery.send({ token });
}

export async function resetPassword(input: {
  token: string;
  password: string;
  ipAddress: string | null;
  userAgent: string | null;
}): Promise<void> {
  await assertAppRole();
  const passwordHash = await hashPassword(input.password);
  const userId = await withRls(authContext("password_reset_consume"), async (db) => {
    const rows = await db.$queryRaw<{ userId: string | null }[]>`
      SELECT app_consume_password_reset(${hashSecret(input.token)}, ${passwordHash}) AS "userId"
    `;
    const id = rows[0]?.userId ?? null;
    if (!id) return null;
    await writeAudit(db, {
      organizationId: null,
      actorUserId: null,
      action: "auth.password_reset_completed",
      entityType: "User",
      entityId: id,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return id;
  });
  if (!userId) {
    throw new AppError(400, "invalid_token", "El enlace no es válido o ya expiró.");
  }
}

export async function changeOwnPassword(
  actor: SessionContext,
  input: { currentPassword: string; newPassword: string; ipAddress: string | null; userAgent: string | null },
): Promise<void> {
  await withRls(actorContext(actor, "change_password"), async (db) => {
    const user = await db.user.findUnique({ where: { id: actor.userId } });
    if (!user || !(await verifyPassword(user.passwordHash, input.currentPassword))) {
      throw new AppError(400, "invalid_password", "La contraseña actual no es correcta.");
    }
    await db.$executeRaw`SELECT app_change_own_password(${actor.userId}, ${await hashPassword(input.newPassword)})`;
    await writeAudit(db, {
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: "auth.password_changed",
      entityType: "User",
      entityId: actor.userId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  });
}

export async function listOwnSessions(actor: SessionContext) {
  return withRls(actorContext(actor), (db) =>
    db.session.findMany({
      where: { userId: actor.userId, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, ipAddress: true, userAgent: true },
    }),
  );
}
