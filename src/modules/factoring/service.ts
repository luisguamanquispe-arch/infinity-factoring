import { randomUUID } from "node:crypto";
import { Prisma } from "@generated/prisma/client";
import { writeAudit } from "@/modules/audit/writer";
import { requirePermission } from "@/modules/identity/user-service";
import type { SessionContext } from "@/modules/identity/types";
import { withRls, type RlsContext } from "@/server/db/rls";
import { AppError } from "@/server/http/errors";

function contextOf(actor: SessionContext): RlsContext {
  return {
    realm: actor.realm,
    organizationId: actor.organizationId,
    userId: actor.userId,
    sessionScope: actor.sessionScope,
  };
}

function requireCompanyActor(actor: SessionContext): string {
  if (actor.realm !== "ORGANIZATION" || !actor.organizationId) {
    throw new AppError(403, "forbidden", "Esta operación corresponde al personal de FLUJO FACTORING.");
  }
  return actor.organizationId;
}

function rethrow(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new AppError(409, "conflict", "Ya existe un cliente con esos datos o la cuenta del portal ya está vinculada.");
  }
  throw error instanceof Error ? error : new Error("Error de base de datos");
}

export async function listCustomers(actor: SessionContext) {
  requirePermission(actor, "customers.read");
  return withRls(contextOf(actor), (db) =>
    db.customer.findMany({
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true, type: true, identification: true, legalName: true,
        firstName: true, lastName: true, email: true, phone: true,
        address: true, economicActivity: true, createdAt: true,
      },
    }),
  );
}

export async function createCustomer(
  actor: SessionContext,
  input: {
    type: "NATURAL_PERSON" | "LEGAL_ENTITY";
    identification: string;
    legalName?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    portalEmail?: string;
    phone?: string;
    address?: string;
    economicActivity?: string;
    notes?: string;
  },
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  const organizationId = requireCompanyActor(actor);
  requirePermission(actor, "customers.create");
  try {
    return await withRls(contextOf(actor), async (db) => {
      const portalUser = input.portalEmail
        ? await db.user.findFirst({ where: { email: input.portalEmail.trim().toLowerCase(), realm: "CLIENT", organizationId, status: "ACTIVE" } })
        : null;
      if (input.portalEmail && !portalUser) {
        throw new AppError(400, "portal_user_not_found", "No existe una cuenta activa del portal con ese correo dentro de FLUJO FACTORING.");
      }
      if (portalUser) {
        const linked = await db.customer.findFirst({ where: { userId: portalUser.id } });
        if (linked) throw new AppError(409, "portal_user_linked", "La cuenta del portal ya está vinculada a otro cliente.");
      }
      const customer = await db.customer.create({
        data: {
          organizationId,
          userId: portalUser?.id ?? null,
          type: input.type,
          identification: input.identification.trim(),
          legalName: input.type === "LEGAL_ENTITY" ? input.legalName?.trim() : null,
          firstName: input.type === "NATURAL_PERSON" ? input.firstName?.trim() : null,
          lastName: input.type === "NATURAL_PERSON" ? input.lastName?.trim() : null,
          email: input.email?.trim().toLowerCase() || null,
          phone: input.phone?.trim() || null,
          address: input.address?.trim() || null,
          economicActivity: input.economicActivity?.trim() || null,
          notes: input.notes?.trim() || null,
        },
      });
      await writeAudit(db, {
        organizationId, actorUserId: actor.userId, action: "customer.created",
        entityType: "Customer", entityId: customer.id,
        ipAddress: meta.ipAddress, userAgent: meta.userAgent,
        newValues: { type: customer.type, identification: customer.identification },
      });
      return customer;
    });
  } catch (error) {
    rethrow(error);
  }
}

export async function listFactoringRequests(actor: SessionContext) {
  if (actor.realm === "CLIENT") requirePermission(actor, "requests.read");
  else {
    requireCompanyActor(actor);
    requirePermission(actor, "requests.read");
  }
  return withRls(contextOf(actor), (db) =>
    db.factoringRequest.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        customer: {
          select: { id: true, type: true, identification: true, legalName: true, firstName: true, lastName: true },
        },
      },
    }),
  );
}

export async function createFactoringRequest(
  actor: SessionContext,
  input: { customerId?: string; subject: string; description?: string },
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  if (!actor.organizationId) throw new AppError(403, "forbidden", "La cuenta no pertenece a FLUJO FACTORING.");
  const isClient = actor.realm === "CLIENT";
  if (!isClient && !input.customerId) {
    throw new AppError(400, "customer_required", "Seleccione un cliente para registrar la solicitud.");
  }
  if (isClient) requirePermission(actor, "requests.create");
  else {
    requireCompanyActor(actor);
    requirePermission(actor, "requests.create");
  }
  try {
    return await withRls(contextOf(actor), async (db) => {
      const customer = isClient
        ? await db.customer.findFirst({ where: { userId: actor.userId, organizationId: actor.organizationId } })
        : await db.customer.findFirst({ where: { id: input.customerId, organizationId: actor.organizationId } });
      if (!customer) {
        throw new AppError(400, "customer_required", isClient
          ? "Su usuario todavía no está vinculado a un registro de cliente. Contacte a FLUJO FACTORING."
          : "Seleccione un cliente válido de FLUJO FACTORING.");
      }
      const request = await db.factoringRequest.create({
        data: {
          organizationId: actor.organizationId,
          customerId: customer.id,
          createdByUserId: actor.userId,
          reference: `SOL-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          subject: input.subject,
          description: input.description?.trim() || null,
          status: isClient ? "SUBMITTED" : "DRAFT",
          submittedAt: isClient ? new Date() : null,
        },
        include: {
          customer: { select: { id: true, identification: true, legalName: true, firstName: true, lastName: true } },
        },
      });
      await writeAudit(db, {
        organizationId: actor.organizationId, actorUserId: actor.userId,
        action: "request.created", entityType: "FactoringRequest", entityId: request.id,
        ipAddress: meta.ipAddress, userAgent: meta.userAgent,
        newValues: { reference: request.reference, customerId: customer.id, status: request.status },
      });
      return request;
    });
  } catch (error) {
    rethrow(error);
  }
}
