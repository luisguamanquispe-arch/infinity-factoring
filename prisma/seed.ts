import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.migrate" });
loadEnv({ path: ".env.seed" });
import { hashPassword } from "../src/server/auth/password";
import { createAdminPrisma } from "../src/server/db/admin-client";
import { ensurePermissions, ensurePlatformRole, provisionOrganization, replaceRolePermissions } from "../src/modules/organization/provision";
import { ORGANIZATION_ROLES } from "../src/modules/identity/catalog";

process.env.INFINITY_ALLOW_ADMIN_DB = "1";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name} para la semilla de desarrollo.`);
  return value;
}

async function main() {
  const db = createAdminPrisma();
  await ensurePermissions(db);
  const platformRoleId = await ensurePlatformRole(db);
  const existing = await db.organization.findUnique({ where: { slug: "flujo-factoring" } });
  const organization = existing
    ? { organizationId: existing.id, roleIds: Object.fromEntries((await db.role.findMany({ where: { organizationId: existing.id } })).map((role) => [role.code, role.id])) }
    : await provisionOrganization(db, {
        slug: "flujo-factoring",
        legalName: "FLUJO FACTORING S.A.",
        representativeName: "Marco Basantes",
        isDevelopmentBootstrap: true,
      });
  for (const template of ORGANIZATION_ROLES) {
    const roleId = organization.roleIds[template.code];
    if (roleId) await replaceRolePermissions(db, roleId, template.permissions);
  }
  const branch = await db.branch.findFirst({ where: { organizationId: organization.organizationId, code: "MATRIZ" } });
  await upsertUser(db, {
    email: required("SEED_PLATFORM_EMAIL"),
    fullName: required("SEED_PLATFORM_NAME"),
    password: required("SEED_PLATFORM_PASSWORD"),
    realm: "PLATFORM",
    organizationId: null,
    branchId: null,
    roleId: platformRoleId,
  });
  await upsertUser(db, {
    email: required("SEED_TENANT_ADMIN_EMAIL"),
    fullName: required("SEED_TENANT_ADMIN_NAME"),
    password: required("SEED_TENANT_ADMIN_PASSWORD"),
    realm: "ORGANIZATION",
    organizationId: organization.organizationId,
    branchId: branch?.id ?? null,
    roleId: organization.roleIds.TENANT_ADMIN,
  });
  await upsertUser(db, {
    email: required("SEED_OPERATOR_EMAIL"),
    fullName: required("SEED_OPERATOR_NAME"),
    password: required("SEED_OPERATOR_PASSWORD"),
    realm: "ORGANIZATION",
    organizationId: organization.organizationId,
    branchId: branch?.id ?? null,
    roleId: organization.roleIds.OPERADOR,
  });
  await upsertUser(db, {
    email: required("SEED_CLIENT_EMAIL"),
    fullName: required("SEED_CLIENT_NAME"),
    password: required("SEED_CLIENT_PASSWORD"),
    realm: "CLIENT",
    organizationId: organization.organizationId,
    branchId: null,
    roleId: organization.roleIds.CLIENTE,
  });
  await db.$disconnect();
}

async function upsertUser(
  db: ReturnType<typeof createAdminPrisma>,
  input: {
    email: string;
    fullName: string;
    password: string;
    realm: "PLATFORM" | "ORGANIZATION" | "CLIENT";
    organizationId: string | null;
    branchId: string | null;
    roleId: string;
  },
) {
  const email = input.email.toLowerCase();
  const passwordHash = await hashPassword(input.password);
  const user = await db.user.upsert({
    where: { email },
    update: { fullName: input.fullName, passwordHash, status: "ACTIVE", realm: input.realm, organizationId: input.organizationId, branchId: input.branchId },
    create: { email, fullName: input.fullName, passwordHash, status: "ACTIVE", realm: input.realm, organizationId: input.organizationId, branchId: input.branchId },
  });
  await db.userRole.deleteMany({ where: { userId: user.id } });
  await db.userRole.create({ data: { userId: user.id, roleId: input.roleId } });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
