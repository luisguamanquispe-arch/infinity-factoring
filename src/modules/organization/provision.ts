import type { Realm } from "@generated/prisma/client";
import { ORGANIZATION_ROLES, PERMISSIONS, PLATFORM_ROLE } from "@/modules/identity/catalog";
import type { Db } from "@/server/db/rls";

export async function ensurePermissions(db: Db): Promise<void> {
  for (const permission of PERMISSIONS) {
    await db.permission.upsert({
      where: { code: permission.code },
      update: { description: permission.description, realm: permission.realm },
      create: permission,
    });
  }
}

export async function replaceRolePermissions(db: Db, roleId: string, codes: string[]): Promise<void> {
  const permissions = await db.permission.findMany({ where: { code: { in: codes } } });
  if (permissions.length !== new Set(codes).size) {
    throw new Error("El catálogo de permisos está incompleto.");
  }
  await db.rolePermission.deleteMany({ where: { roleId } });
  if (permissions.length > 0) {
    await db.rolePermission.createMany({
      data: permissions.map((permission) => ({ roleId, permissionId: permission.id })),
    });
  }
}

export async function ensurePlatformRole(db: Db): Promise<string> {
  const role = await db.role.upsert({
    where: { scopeKey_code: { scopeKey: "PLATFORM", code: PLATFORM_ROLE.code } },
    update: { name: PLATFORM_ROLE.name, description: PLATFORM_ROLE.description },
    create: {
      scopeKey: "PLATFORM",
      code: PLATFORM_ROLE.code,
      name: PLATFORM_ROLE.name,
      description: PLATFORM_ROLE.description,
      isSystem: true,
    },
  });
  await replaceRolePermissions(db, role.id, PLATFORM_ROLE.permissions);
  return role.id;
}

export async function provisionOrganization(
  db: Db,
  input: {
    slug: string;
    legalName: string;
    tradeName?: string | null;
    representativeName?: string | null;
    isDevelopmentBootstrap?: boolean;
  },
): Promise<{ organizationId: string; branchId: string; roleIds: Record<string, string> }> {
  const organization = await db.organization.create({
    data: {
      slug: input.slug,
      legalName: input.legalName,
      tradeName: input.tradeName ?? null,
      representativeName: input.representativeName ?? null,
      isDevelopmentBootstrap: input.isDevelopmentBootstrap ?? false,
      status: "ACTIVE",
    },
  });
  const branch = await db.branch.create({
    data: {
      organizationId: organization.id,
      code: "MATRIZ",
      name: "Matriz",
      status: "ACTIVE",
    },
  });
  const roleIds: Record<string, string> = {};
  for (const template of ORGANIZATION_ROLES) {
    const role = await db.role.create({
      data: {
        organizationId: organization.id,
        scopeKey: organization.id,
        code: template.code,
        name: template.name,
        description: template.description,
        isSystem: true,
      },
    });
    await replaceRolePermissions(db, role.id, template.permissions);
    roleIds[template.code] = role.id;
  }
  return { organizationId: organization.id, branchId: branch.id, roleIds };
}

export function roleMatchesRealm(roleCode: string, realm: Realm, organizationId: string | null): boolean {
  if (realm === "PLATFORM") return roleCode === "SUPER_ADMIN" && organizationId === null;
  if (realm === "CLIENT") return roleCode === "CLIENTE";
  return roleCode !== "CLIENTE" && roleCode !== "SUPER_ADMIN";
}
