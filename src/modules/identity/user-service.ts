import { Prisma, type Realm, type UserStatus } from "@generated/prisma/client";
import { writeAudit } from "@/modules/audit/writer";
import { permissionFor } from "@/modules/identity/catalog";
import { emptyToNull } from "@/modules/identity/schemas";
import type { SessionContext } from "@/modules/identity/types";
import { hashPassword } from "@/server/auth/password";
import { withRls, type RlsContext } from "@/server/db/rls";
import { AppError } from "@/server/http/errors";
import { roleMatchesRealm } from "@/modules/organization/provision";

function contextOf(actor: SessionContext): RlsContext {
  return {
    realm: actor.realm,
    organizationId: actor.organizationId,
    userId: actor.userId,
    sessionScope: actor.sessionScope,
  };
}

export function requirePermission(actor: SessionContext, action: Parameters<typeof permissionFor>[1]): void {
  const code = permissionFor(actor.realm, action);
  if (!code || !actor.permissions.includes(code)) {
    throw new AppError(403, "forbidden", "No tiene permiso para esta operación.");
  }
}

function rethrow(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new AppError(409, "conflict", "Ya existe un registro con esos datos.");
  }
  const message = error instanceof Error ? error.message : "";
  if (message.includes("last super admin")) {
    throw new AppError(409, "last_super_admin", "No se puede desactivar al último administrador de plataforma.");
  }
  if (message.includes("branch mismatch")) {
    throw new AppError(400, "branch_mismatch", "La sucursal no pertenece a la empresa del usuario.");
  }
  throw error instanceof Error ? error : new Error("Error de base de datos");
}

export type UserRecord = {
  id: string;
  fullName: string;
  email: string;
  realm: Realm;
  status: UserStatus;
  organizationId: string | null;
  organizationName: string | null;
  branchId: string | null;
  branchName: string | null;
  roleId: string | null;
  roleName: string | null;
};

export async function listUsers(actor: SessionContext): Promise<UserRecord[]> {
  requirePermission(actor, "users.read");
  const users = await withRls(contextOf(actor), (db) =>
    db.user.findMany({
      include: {
        organization: { select: { legalName: true } },
        branch: { select: { name: true } },
        roles: { include: { role: { select: { id: true, name: true } } } },
      },
      orderBy: { fullName: "asc" },
    }),
  );
  return users.map((user) => ({
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    realm: user.realm,
    status: user.status,
    organizationId: user.organizationId,
    organizationName: user.organization?.legalName ?? null,
    branchId: user.branchId,
    branchName: user.branch?.name ?? null,
    roleId: user.roles[0]?.role.id ?? null,
    roleName: user.roles[0]?.role.name ?? null,
  }));
}

export async function getUser(actor: SessionContext, userId: string): Promise<UserRecord> {
  const users = await listUsers(actor);
  const user = users.find((item) => item.id === userId);
  if (!user) throw new AppError(404, "not_found", "El usuario no existe.");
  return user;
}

export async function createUser(
  actor: SessionContext,
  input: {
    fullName: string;
    email: string;
    password: string;
    realm: Realm;
    organizationId?: string | null;
    branchId?: string | null;
    roleId: string;
  },
  meta: { ipAddress: string | null; userAgent: string | null },
): Promise<UserRecord> {
  requirePermission(actor, "users.create");
  const organizationId = actor.realm === "PLATFORM" ? emptyToNull(input.organizationId) : actor.organizationId;
  if (actor.realm !== "PLATFORM" && input.realm === "PLATFORM") {
    throw new AppError(403, "forbidden", "No puede crear usuarios de plataforma.");
  }
  if (input.realm === "PLATFORM" && organizationId) {
    throw new AppError(400, "validation", "Un usuario de plataforma no pertenece a una empresa.");
  }
  if (input.realm !== "PLATFORM" && !organizationId) {
    throw new AppError(400, "validation", "Seleccione la empresa del usuario.");
  }
  const passwordHash = await hashPassword(input.password);
  try {
    const createdId = await withRls(contextOf(actor), async (db) => {
      const role = await db.role.findUnique({ where: { id: input.roleId } });
      if (!role || !roleMatchesRealm(role.code, input.realm, organizationId)) {
        throw new AppError(400, "validation", "El rol no corresponde al ámbito del usuario.");
      }
      if (input.realm === "PLATFORM" && role.scopeKey !== "PLATFORM") {
        throw new AppError(400, "validation", "Seleccione el rol de plataforma.");
      }
      if (organizationId && role.organizationId !== organizationId) {
        throw new AppError(400, "validation", "El rol no pertenece a esa empresa.");
      }
      const branchId = emptyToNull(input.branchId);
      if (branchId) {
        const branch = await db.branch.findFirst({ where: { id: branchId, organizationId: organizationId ?? undefined } });
        if (!branch) throw new AppError(400, "branch_mismatch", "La sucursal no pertenece a la empresa del usuario.");
      }
      const user = await db.user.create({
        data: {
          fullName: input.fullName,
          email: input.email,
          passwordHash,
          realm: input.realm,
          organizationId,
          branchId: input.realm === "PLATFORM" ? null : branchId,
          status: "ACTIVE",
        },
      });
      await db.userRole.create({ data: { userId: user.id, roleId: role.id } });
      await writeAudit(db, {
        organizationId,
        actorUserId: actor.userId,
        action: "user.created",
        entityType: "User",
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        newValues: { email: user.email, fullName: user.fullName, realm: user.realm, role: role.code },
      });
      return user.id;
    });
    return getUser(actor, createdId);
  } catch (error) {
    rethrow(error);
  }
}

export async function updateUser(
  actor: SessionContext,
  userId: string,
  input: { fullName?: string; status?: UserStatus; branchId?: string | null; roleId?: string },
  meta: { ipAddress: string | null; userAgent: string | null },
): Promise<UserRecord> {
  requirePermission(actor, "users.update");
  const current = await getUser(actor, userId);
  try {
    await withRls(contextOf(actor), async (db) => {
      if (input.fullName && input.fullName !== current.fullName) {
        await db.user.update({ where: { id: userId }, data: { fullName: input.fullName } });
      }
      if (input.roleId && input.roleId !== current.roleId) {
        const role = await db.role.findUnique({ where: { id: input.roleId } });
        if (!role || !roleMatchesRealm(role.code, current.realm, current.organizationId)) {
          throw new AppError(400, "validation", "El rol no corresponde al usuario.");
        }
        if (current.organizationId && role.organizationId !== current.organizationId) {
          throw new AppError(400, "validation", "El rol no pertenece a la empresa del usuario.");
        }
        await db.userRole.deleteMany({ where: { userId } });
        await db.userRole.create({ data: { userId, roleId: role.id } });
      }
      if (input.status || input.branchId !== undefined) {
        await db.$executeRaw`
          SELECT app_admin_update_user(
            ${userId},
            ${input.status ?? current.status}::"UserStatus",
            ${input.branchId === undefined ? current.branchId : input.branchId}
          )
        `;
      }
      await writeAudit(db, {
        organizationId: current.organizationId,
        actorUserId: actor.userId,
        action: "user.updated",
        entityType: "User",
        entityId: userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        previousValues: { fullName: current.fullName, status: current.status, branchId: current.branchId, roleId: current.roleId },
        newValues: input,
      });
    });
  } catch (error) {
    rethrow(error);
  }
  return getUser(actor, userId);
}

export async function updateOwnProfile(
  actor: SessionContext,
  fullName: string,
  meta: { ipAddress: string | null; userAgent: string | null },
): Promise<void> {
  requirePermission(actor, "profile.update");
  await withRls(contextOf(actor), async (db) => {
    await db.user.update({ where: { id: actor.userId }, data: { fullName } });
    await writeAudit(db, {
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: "user.updated",
      entityType: "User",
      entityId: actor.userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      previousValues: { fullName: actor.fullName },
      newValues: { fullName },
    });
  });
}

export type RoleRecord = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scopeKey: string;
  permissions: { code: string; description: string }[];
};

export async function listRoles(actor: SessionContext): Promise<RoleRecord[]> {
  requirePermission(actor, "roles.read");
  const roles = await withRls(contextOf(actor), (db) =>
    db.role.findMany({
      include: { permissions: { include: { permission: true } } },
      orderBy: { name: "asc" },
    }),
  );
  return roles.map((role) => ({
    id: role.id,
    code: role.code,
    name: role.name,
    description: role.description,
    scopeKey: role.scopeKey,
    permissions: role.permissions.map((link) => ({
      code: link.permission.code,
      description: link.permission.description,
    })),
  }));
}

export async function listAssignablePermissions(actor: SessionContext) {
  requirePermission(actor, "roles.read");
  return withRls(contextOf(actor), (db) =>
    db.permission.findMany({ orderBy: { code: "asc" } }),
  );
}

export async function updateRolePermissions(
  actor: SessionContext,
  roleId: string,
  permissionCodes: string[],
  meta: { ipAddress: string | null; userAgent: string | null },
): Promise<void> {
  requirePermission(actor, "roles.update");
  await withRls(contextOf(actor), async (db) => {
    const role = await db.role.findUnique({
      where: { id: roleId },
      include: { permissions: { include: { permission: true } } },
    });
    if (!role) throw new AppError(404, "not_found", "El rol no existe.");
    const expectedRealm: Realm = role.scopeKey === "PLATFORM" ? "PLATFORM" : role.code === "CLIENTE" ? "CLIENT" : "ORGANIZATION";
    const permissions = await db.permission.findMany({ where: { code: { in: permissionCodes } } });
    if (permissions.length !== new Set(permissionCodes).size) {
      throw new AppError(400, "validation", "Hay permisos que no existen.");
    }
    if (permissions.some((permission) => permission.realm !== expectedRealm)) {
      throw new AppError(400, "validation", "Un rol solo puede recibir permisos de su ámbito.");
    }
    if (role.code === "SUPER_ADMIN" && role.scopeKey === "PLATFORM") {
      for (const required of ["platform.roles.update", "platform.users.update", "platform.organizations.read"]) {
        if (!permissionCodes.includes(required)) {
          throw new AppError(409, "protected_role", "El administrador de plataforma debe conservar la administración básica.");
        }
      }
    }
    await db.rolePermission.deleteMany({ where: { roleId } });
    if (permissions.length > 0) {
      await db.rolePermission.createMany({
        data: permissions.map((permission) => ({ roleId, permissionId: permission.id })),
      });
    }
    await writeAudit(db, {
      organizationId: role.organizationId,
      actorUserId: actor.userId,
      action: "role.permissions_updated",
      entityType: "Role",
      entityId: roleId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      previousValues: { permissions: role.permissions.map((link) => link.permission.code) },
      newValues: { permissions: permissionCodes },
    });
  });
}
