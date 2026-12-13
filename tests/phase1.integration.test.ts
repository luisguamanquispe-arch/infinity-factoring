import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { login, requestPasswordReset, resetPassword, resolveSession } from "@/modules/identity/auth-service";
import { getUser, listUsers } from "@/modules/identity/user-service";
import { createOrganization, listBranches, updateBranch } from "@/modules/organization/service";
import { ensurePermissions, ensurePlatformRole } from "@/modules/organization/provision";
import { hashSecret, newSecret } from "@/server/auth/cookies";
import { hashPassword } from "@/server/auth/password";
import { createAdminPrisma } from "@/server/db/admin-client";
import { assertAppRole, disconnectAppPrisma, getAppPrisma } from "@/server/db/client";
import { withRls } from "@/server/db/rls";
import { loginHandler, sessionHandler, usersHandler } from "@/server/http/handlers";
import { createRequestDocument, getRequestDocument } from "@/modules/factoring/service";
import { deletePrivateUpload } from "@/modules/factoring/private-storage";

const meta = { ipAddress: "203.0.113.10", userAgent: "vitest" };
const password = "Clave-Prueba-123";
let passwordHash = "";
const admin = createAdminPrisma();

type World = {
  platformToken: string;
  orgA: string;
  orgB: string;
  branchA: string;
  branchB: string;
  adminAToken: string;
  clientAToken: string;
  clientBId: string;
  noPermToken: string;
};

let world: World;

beforeAll(async () => {
  passwordHash = await hashPassword(password);
  if (!passwordHash.startsWith("$argon2id$")) {
    throw new Error("El hash debe usar Argon2id.");
  }
});

beforeEach(async () => {
  await admin.$executeRawUnsafe(`
    TRUNCATE TABLE
      "AuditLog",
      "PasswordResetToken",
      "Session",
      "UserRole",
      "RolePermission",
      "Role",
      "User",
      "Branch",
      "FinancialParameterVersion",
      "FinancialParameter",
      "Organization",
      "Permission"
    RESTART IDENTITY CASCADE
  `);
  await ensurePermissions(admin);
  const platformRoleId = await ensurePlatformRole(admin);
  const platformUser = await admin.user.create({
    data: {
      email: "plataforma@prueba.local",
      fullName: "Plataforma de prueba",
      passwordHash,
      realm: "PLATFORM",
      status: "ACTIVE",
      roles: { create: { roleId: platformRoleId } },
    },
  });
  const platformLogin = await login({ email: platformUser.email, password, ...meta });
  const platform = await resolveSession(platformLogin.token);
  if (!platform) throw new Error("No se resolvió la sesión de plataforma.");
  const orgA = await createOrganization(platform, { legalName: "Empresa A de prueba", slug: "empresa-a" }, meta);
  const orgB = await createOrganization(platform, { legalName: "Empresa B de prueba", slug: "empresa-b" }, meta);
  const adminA = await admin.user.create({
    data: {
      email: "admin-a@prueba.local",
      fullName: "Admin A",
      passwordHash,
      realm: "ORGANIZATION",
      organizationId: orgA.organizationId,
      status: "ACTIVE",
      roles: { create: { roleId: orgA.roleIds.TENANT_ADMIN } },
    },
  });
  await admin.user.create({
    data: {
      email: "admin-b@prueba.local",
      fullName: "Admin B",
      passwordHash,
      realm: "ORGANIZATION",
      organizationId: orgB.organizationId,
      status: "ACTIVE",
      roles: { create: { roleId: orgB.roleIds.TENANT_ADMIN } },
    },
  });
  const clientA = await admin.user.create({
    data: {
      email: "cliente-a@prueba.local",
      fullName: "Cliente A",
      passwordHash,
      realm: "CLIENT",
      organizationId: orgA.organizationId,
      status: "ACTIVE",
      roles: { create: { roleId: orgA.roleIds.CLIENTE } },
    },
  });
  const clientB = await admin.user.create({
    data: {
      email: "cliente-b@prueba.local",
      fullName: "Cliente B",
      passwordHash,
      realm: "CLIENT",
      organizationId: orgA.organizationId,
      status: "ACTIVE",
      roles: { create: { roleId: orgA.roleIds.CLIENTE } },
    },
  });
  const noPerm = await admin.user.create({
    data: {
      email: "sin-permiso@prueba.local",
      fullName: "Sin permiso",
      passwordHash,
      realm: "ORGANIZATION",
      organizationId: orgA.organizationId,
      status: "ACTIVE",
    },
  });
  world = {
    platformToken: platformLogin.token,
    orgA: orgA.organizationId,
    orgB: orgB.organizationId,
    branchA: orgA.branchId,
    branchB: orgB.branchId,
    adminAToken: (await login({ email: adminA.email, password, ...meta })).token,
    clientAToken: (await login({ email: clientA.email, password, ...meta })).token,
    clientBId: clientB.id,
    noPermToken: (await login({ email: noPerm.email, password, ...meta })).token,
  };
});

afterAll(async () => {
  await admin.$disconnect();
  await disconnectAppPrisma();
});

function request(method: string, cookie?: string, body?: unknown) {
  return new Request("http://localhost:3000/api/test", {
    method,
    headers: {
      origin: "http://localhost:3000",
      ...(body ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie: `if_session=${encodeURIComponent(cookie)}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe("fase 1", () => {
  it("acepta un ingreso correcto y rechaza la contraseña incorrecta", async () => {
    const ok = await loginHandler(request("POST", undefined, { email: "admin-a@prueba.local", password }));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("set-cookie")).toContain("HttpOnly");
    const bad = await loginHandler(request("POST", undefined, { email: "admin-a@prueba.local", password: "clave-incorrecta" }));
    expect(bad.status).toBe(401);
    const body = await bad.json();
    expect(body.error.message).toBe("Correo o contraseña incorrectos.");
  });

  it("rechaza una sesión expirada", async () => {
    const token = newSecret();
    const user = await admin.user.findUniqueOrThrow({ where: { email: "admin-a@prueba.local" } });
    await admin.session.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        tokenHash: hashSecret(token),
        expiresAt: new Date(Date.now() - 60_000),
        idleExpiresAt: new Date(Date.now() + 60_000),
      },
    });
    const response = await sessionHandler(request("GET", token));
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("session_expired");
  });

  it("rechaza a un usuario sin permisos y protege el endpoint sin sesión", async () => {
    const anonymous = await usersHandler(request("GET"));
    expect(anonymous.status).toBe(401);
    const denied = await usersHandler(request("GET", world.noPermToken));
    expect(denied.status).toBe(403);
  });

  it("impide que la organización A consulte datos de la B", async () => {
    const actor = await resolveSession(world.adminAToken);
    if (!actor) throw new Error("sin sesión");
    const branches = await listBranches(actor);
    expect(branches.map((branch) => branch.organizationId)).toEqual([world.orgA]);
    await expect(updateBranch(actor, world.branchB, { name: "Ajena", status: "ACTIVE" }, meta)).rejects.toMatchObject({
      code: "not_found",
    });
    const direct = await withRls(
      { realm: "ORGANIZATION", organizationId: world.orgA, userId: actor.userId, sessionScope: "organization" },
      (db) => db.branch.findMany(),
    );
    expect(direct.some((branch) => branch.organizationId === world.orgB)).toBe(false);
  });

  it("impide que un cliente consulte a otro cliente", async () => {
    const actor = await resolveSession(world.clientAToken);
    if (!actor) throw new Error("sin sesión");
    await expect(getUser(actor, world.clientBId)).rejects.toMatchObject({ status: 403 });
    const visible = await withRls(
      { realm: "CLIENT", organizationId: world.orgA, userId: actor.userId, sessionScope: "self" },
      (db) => db.user.findMany(),
    );
    expect(visible.map((user) => user.id)).toEqual([actor.userId]);
  });

  it("registra la auditoría y no permite modificarla", async () => {
    const logs = await admin.auditLog.findMany({ where: { action: "auth.login_succeeded" } });
    expect(logs.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toContain(passwordHash);
    await expect(getAppPrisma().$executeRaw`UPDATE "AuditLog" SET action = 'alterado'`).rejects.toThrow();
    await expect(admin.$executeRaw`UPDATE "AuditLog" SET action = 'alterado'`).rejects.toThrow(/append-only/);
  });

  it("mantiene vacíos los parámetros financieros y aplica las migraciones en la base de prueba", async () => {
    await assertAppRole();
    const role = await getAppPrisma().$queryRaw<{ current_database: string; rolname: string; rolsuper: boolean }[]>`
      SELECT current_database(), rolname, rolsuper
      FROM pg_roles
      WHERE rolname = current_user
    `;
    expect(role[0]?.current_database).toBe("infinity_factoring_test");
    expect(role[0]?.rolname).toBe("infinity_app");
    expect(role[0]?.rolsuper).toBe(false);
    expect(process.env.DATABASE_URL).toContain("127.0.0.1:54329");
    const migrations = await admin.$queryRaw<{ migration_name: string }[]>`
      SELECT migration_name FROM "_prisma_migrations" ORDER BY migration_name
    `;
    expect(migrations.map((item) => item.migration_name).some((name) => name.includes("init_identity"))).toBe(true);
    expect(migrations.map((item) => item.migration_name).some((name) => name.includes("row_level_security"))).toBe(true);
    const actor = await resolveSession(world.adminAToken);
    if (!actor) throw new Error("sin sesión");
    await expect(
      withRls(
        { realm: actor.realm, organizationId: actor.organizationId, userId: actor.userId, sessionScope: actor.sessionScope },
        (db) =>
          db.financialParameter.create({
            data: { organizationId: world.orgA, code: "TASA", name: "No debe guardarse" },
          }),
      ),
    ).rejects.toThrow();
    const count = await admin.financialParameter.count();
    expect(count).toBe(0);
  });

  it("limita la descarga de documentos al cliente titular de la solicitud", async () => {
    const clientA = await admin.user.findUniqueOrThrow({ where: { email: "cliente-a@prueba.local" } });
    const clientAActor = await resolveSession(world.clientAToken);
    const clientBToken = (await login({ email: "cliente-b@prueba.local", password, ...meta })).token;
    const clientBActor = await resolveSession(clientBToken);
    if (!clientAActor || !clientBActor) throw new Error("No se resolvieron las sesiones de los clientes.");

    const customer = await admin.customer.create({
      data: {
        organizationId: world.orgA,
        userId: clientA.id,
        type: "LEGAL_ENTITY",
        identification: "DOC-CLIENTE-A",
        legalName: "Cliente A de prueba",
      },
    });
    const requestRecord = await admin.factoringRequest.create({
      data: {
        organizationId: world.orgA,
        customerId: customer.id,
        createdByUserId: clientA.id,
        reference: "SOL-TEST-DOC-CLIENTE-A",
        subject: "Solicitud de prueba con documento",
        status: "SUBMITTED",
        submittedAt: new Date(),
      },
    });

    const file = new File([Buffer.from("%PDF-1.7\\ncontenido de prueba")], "evidencia.pdf", {
      type: "application/pdf",
    });
    const uploaded = await createRequestDocument(clientAActor, requestRecord.id, file, meta);
    const stored = await admin.requestDocument.findUniqueOrThrow({
      where: { id: uploaded.id },
      select: { storageKey: true },
    });
    try {
      const ownDocument = await getRequestDocument(clientAActor, uploaded.id, meta);
      expect(ownDocument.id).toBe(uploaded.id);
      await expect(getRequestDocument(clientBActor, uploaded.id, meta)).rejects.toMatchObject({
        status: 404,
        code: "document_not_found",
      });
    } finally {
      await deletePrivateUpload(stored.storageKey);
    }
  });

  it("restablece la contraseña sin devolver el token y revoca la sesión anterior", async () => {
    let issued = "";
    await requestPasswordReset(
      { email: "cliente-a@prueba.local", ...meta },
      { async send({ token }) { issued = token; } },
    );
    expect(issued.length).toBeGreaterThan(20);
    const forgot = await (await import("@/server/http/handlers")).forgotHandler(
      request("POST", undefined, { email: "nadie@prueba.local" }),
    );
    const body = await forgot.json();
    expect(JSON.stringify(body)).not.toContain("token");
    await resetPassword({ token: issued, password: "Otra-Clave-123", ...meta });
    const oldSession = await sessionHandler(request("GET", world.clientAToken));
    expect(oldSession.status).toBe(401);
    const next = await login({ email: "cliente-a@prueba.local", password: "Otra-Clave-123", ...meta });
    expect(next.user.email).toBe("cliente-a@prueba.local");
    expect((await listUsers(await resolveSession(world.platformToken) as NonNullable<Awaited<ReturnType<typeof resolveSession>>>)).length).toBeGreaterThan(0);
  });
});
