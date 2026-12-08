import { writeAudit } from "@/modules/audit/writer";
import { permissionFor } from "@/modules/identity/catalog";
import { requirePermission } from "@/modules/identity/user-service";
import type { SessionContext } from "@/modules/identity/types";
import { emptyToNull } from "@/modules/identity/schemas";
import { provisionOrganization } from "@/modules/organization/provision";
import { withRls, type RlsContext } from "@/server/db/rls";
import { AppError } from "@/server/http/errors";
import { Prisma } from "@generated/prisma/client";

function contextOf(actor: SessionContext): RlsContext {
  return {
    realm: actor.realm,
    organizationId: actor.organizationId,
    userId: actor.userId,
    sessionScope: actor.sessionScope,
  };
}

function rethrow(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new AppError(409, "conflict", "Ya existe un registro con esos datos.");
  }
  throw error instanceof Error ? error : new Error("Error de base de datos");
}

export async function listOrganizations(actor: SessionContext) {
  requirePermission(actor, "organizations.read");
  return withRls(contextOf(actor), (db) =>
    db.organization.findMany({
      orderBy: { legalName: "asc" },
      include: { _count: { select: { users: true, branches: true } } },
    }),
  );
}

export async function createOrganization(
  actor: SessionContext,
  input: { legalName: string; tradeName?: string | null; representativeName?: string | null; slug: string },
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  requirePermission(actor, "organizations.create");
  try {
    return await withRls(contextOf(actor), async (db) => {
      const created = await provisionOrganization(db, {
        ...input,
        tradeName: emptyToNull(input.tradeName),
        representativeName: emptyToNull(input.representativeName),
        isDevelopmentBootstrap: false,
      });
      await writeAudit(db, {
        organizationId: created.organizationId,
        actorUserId: actor.userId,
        action: "organization.created",
        entityType: "Organization",
        entityId: created.organizationId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        newValues: { legalName: input.legalName, slug: input.slug },
      });
      return created;
    });
  } catch (error) {
    rethrow(error);
  }
}

export async function updateOrganization(
  actor: SessionContext,
  organizationId: string,
  input: { legalName: string; tradeName?: string | null; representativeName?: string | null; status: "ACTIVE" | "SUSPENDED" },
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  requirePermission(actor, "organizations.update");
  try {
    await withRls(contextOf(actor), async (db) => {
      const current = await db.organization.findUnique({ where: { id: organizationId } });
      if (!current) throw new AppError(404, "not_found", "La organización no existe.");
      await db.organization.update({
        where: { id: organizationId },
        data: {
          legalName: input.legalName,
          tradeName: emptyToNull(input.tradeName),
          representativeName: emptyToNull(input.representativeName),
          status: input.status,
        },
      });
      await writeAudit(db, {
        organizationId,
        actorUserId: actor.userId,
        action: "organization.updated",
        entityType: "Organization",
        entityId: organizationId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        previousValues: {
          legalName: current.legalName,
          tradeName: current.tradeName,
          representativeName: current.representativeName,
          status: current.status,
        },
        newValues: input,
      });
    });
  } catch (error) {
    rethrow(error);
  }
}

export async function listBranches(actor: SessionContext) {
  requirePermission(actor, "branches.read");
  return withRls(contextOf(actor), (db) =>
    db.branch.findMany({
      orderBy: [{ organization: { legalName: "asc" } }, { name: "asc" }],
      include: { organization: { select: { legalName: true } } },
    }),
  );
}

export async function createBranch(
  actor: SessionContext,
  input: { organizationId?: string | null; code: string; name: string; address?: string | null; phone?: string | null },
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  requirePermission(actor, "branches.manage");
  const organizationId = actor.realm === "PLATFORM" ? emptyToNull(input.organizationId) : actor.organizationId;
  if (!organizationId) throw new AppError(400, "validation", "Seleccione la empresa de la sucursal.");
  try {
    return await withRls(contextOf(actor), async (db) => {
      const branch = await db.branch.create({
        data: {
          organizationId,
          code: input.code,
          name: input.name,
          address: emptyToNull(input.address),
          phone: emptyToNull(input.phone),
          status: "ACTIVE",
        },
      });
      await writeAudit(db, {
        organizationId,
        actorUserId: actor.userId,
        action: "branch.created",
        entityType: "Branch",
        entityId: branch.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        newValues: { code: branch.code, name: branch.name },
      });
      return branch;
    });
  } catch (error) {
    rethrow(error);
  }
}

export async function updateBranch(
  actor: SessionContext,
  branchId: string,
  input: { name: string; address?: string | null; phone?: string | null; status: "ACTIVE" | "INACTIVE" },
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  requirePermission(actor, "branches.manage");
  await withRls(contextOf(actor), async (db) => {
    const current = await db.branch.findUnique({ where: { id: branchId } });
    if (!current) throw new AppError(404, "not_found", "La sucursal no existe.");
    await db.branch.update({
      where: { id: branchId },
      data: {
        name: input.name,
        address: emptyToNull(input.address),
        phone: emptyToNull(input.phone),
        status: input.status,
      },
    });
    await writeAudit(db, {
      organizationId: current.organizationId,
      actorUserId: actor.userId,
      action: "branch.updated",
      entityType: "Branch",
      entityId: branchId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      previousValues: { name: current.name, status: current.status, address: current.address, phone: current.phone },
      newValues: input,
    });
  });
}

export async function dashboardData(actor: SessionContext) {
  const can = (action: Parameters<typeof permissionFor>[1]) => {
    const code = permissionFor(actor.realm, action);
    return Boolean(code && actor.permissions.includes(code));
  };
  const users = can("users.read");
  const branches = can("branches.read");
  const organizations = can("organizations.read");
  const parameters = can("financial_parameters.read");
  const audit = can("audit.read");
  return withRls(contextOf(actor), async (db) => ({
    userCount: users ? await db.user.count() : null,
    branchCount: branches ? await db.branch.count() : null,
    organizationCount: organizations ? await db.organization.count() : null,
    parameterCount: parameters ? await db.financialParameter.count() : null,
    audit: audit
      ? await db.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 8,
          include: { actor: { select: { fullName: true } } },
        })
      : [],
  }));
}
