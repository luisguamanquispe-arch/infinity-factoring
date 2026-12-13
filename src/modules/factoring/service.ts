import { randomUUID } from "node:crypto";
import { Prisma } from "@generated/prisma/client";
import { writeAudit } from "@/modules/audit/writer";
import { deletePrivateUpload, savePrivateUpload } from "@/modules/factoring/private-storage";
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
    throw new AppError(409, "conflict", "Ya existe un registro con esos datos.");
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
        documents: {
          orderBy: { createdAt: "desc" },
          select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
        },
        observations: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            body: true,
            createdAt: true,
            responses: {
              orderBy: { createdAt: "asc" },
              select: { id: true, body: true, createdAt: true },
            },
          },
        },
        // La identidad de los aprobadores es información interna; no se consulta ni serializa en el portal del cliente.
        approvals: actor.realm === "CLIENT" ? false : {
          orderBy: { approvalNumber: "asc" },
          include: { approver: { select: { id: true, fullName: true } } },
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
  const organizationId = actor.organizationId;
  if (!organizationId) throw new AppError(403, "forbidden", "La cuenta no pertenece a FLUJO FACTORING.");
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
        ? await db.customer.findFirst({ where: { userId: actor.userId, organizationId: organizationId } })
        : await db.customer.findFirst({ where: { id: input.customerId, organizationId: organizationId } });
      if (!customer) {
        throw new AppError(400, "customer_required", isClient
          ? "Su usuario todavía no está vinculado a un registro de cliente. Contacte a FLUJO FACTORING."
          : "Seleccione un cliente válido de FLUJO FACTORING.");
      }
      const request = await db.factoringRequest.create({
        data: {
          organizationId: organizationId,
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
        organizationId: organizationId, actorUserId: actor.userId,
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


export async function createRequestDocument(
  actor: SessionContext,
  requestId: string,
  file: File,
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  const organizationId = actor.organizationId;
  if (!organizationId) throw new AppError(403, "forbidden", "La cuenta no pertenece a FLUJO FACTORING.");
  if (actor.realm === "CLIENT") requirePermission(actor, "requests.create");
  else {
    requireCompanyActor(actor);
    requirePermission(actor, "requests.create");
  }

  const cleanup: { storageKey?: string } = {};
  try {
    const result = await withRls(contextOf(actor), async (db) => {
      const request = await db.factoringRequest.findFirst({
        where: { id: requestId, organizationId: organizationId },
        select: { id: true, reference: true },
      });
      if (!request) throw new AppError(404, "request_not_found", "La solicitud no existe o no tiene acceso.");

      const upload = await savePrivateUpload(file);
      cleanup.storageKey = upload.storageKey;
      const document = await db.requestDocument.create({
        data: {
          organizationId: organizationId,
          requestId,
          uploadedByUserId: actor.userId,
          originalName: upload.originalName,
          storageKey: upload.storageKey,
          mimeType: upload.mimeType,
          sizeBytes: upload.sizeBytes,
          sha256: upload.sha256,
        },
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
      });
      await writeAudit(db, {
        organizationId: organizationId,
        actorUserId: actor.userId,
        action: "request.document.uploaded",
        entityType: "RequestDocument",
        entityId: document.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        newValues: { requestId, reference: request.reference, mimeType: document.mimeType, sizeBytes: document.sizeBytes },
      });
      return document;
    });
    return result;
  } catch (error) {
    if (cleanup.storageKey) await deletePrivateUpload(cleanup.storageKey);
    rethrow(error);
  }
}

export async function getRequestDocument(
  actor: SessionContext,
  documentId: string,
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  const organizationId = actor.organizationId;
  if (!organizationId) throw new AppError(403, "forbidden", "La cuenta no pertenece a FLUJO FACTORING.");
  if (actor.realm === "CLIENT") requirePermission(actor, "requests.read");
  else {
    requireCompanyActor(actor);
    requirePermission(actor, "requests.read");
  }
  return withRls(contextOf(actor), async (db) => {
    const document = await db.requestDocument.findFirst({
      where: { id: documentId, organizationId: organizationId },
      select: { id: true, requestId: true, originalName: true, storageKey: true, mimeType: true, sizeBytes: true, sha256: true },
    });
    if (!document) throw new AppError(404, "document_not_found", "El documento no existe o no tiene acceso.");
    await writeAudit(db, {
      organizationId: organizationId,
      actorUserId: actor.userId,
      action: "request.document.downloaded",
      entityType: "RequestDocument",
      entityId: document.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      newValues: { requestId: document.requestId, mimeType: document.mimeType, sizeBytes: document.sizeBytes },
    });
    return document;
  });
}


export async function createRequestObservation(
  actor: SessionContext,
  requestId: string,
  body: string,
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  const organizationId = requireCompanyActor(actor);
  requirePermission(actor, "requests.update");
  return withRls(contextOf(actor), async (db) => {
    const request = await db.factoringRequest.findFirst({
      where: { id: requestId, organizationId },
      select: { id: true, reference: true },
    });
    if (!request) throw new AppError(404, "request_not_found", "La solicitud no existe o no tiene acceso.");
    const observation = await db.requestObservation.create({
      data: { organizationId, requestId, authorUserId: actor.userId, body: body.trim() },
      select: { id: true, body: true, createdAt: true },
    });
    await writeAudit(db, {
      organizationId, actorUserId: actor.userId, action: "request.observation.created",
      entityType: "RequestObservation", entityId: observation.id,
      ipAddress: meta.ipAddress, userAgent: meta.userAgent,
      newValues: { requestId, reference: request.reference },
    });
    return observation;
  });
}

export async function respondToRequestObservation(
  actor: SessionContext,
  observationId: string,
  body: string,
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  const organizationId = actor.organizationId;
  if (!organizationId) throw new AppError(403, "forbidden", "La cuenta no pertenece a FLUJO FACTORING.");
  if (actor.realm !== "CLIENT") throw new AppError(403, "forbidden", "Esta respuesta corresponde al cliente titular de la solicitud.");
  requirePermission(actor, "requests.respond");
  return withRls(contextOf(actor), async (db) => {
    const observation = await db.requestObservation.findFirst({
      where: { id: observationId, organizationId },
      select: { id: true, requestId: true },
    });
    if (!observation) throw new AppError(404, "observation_not_found", "La observación no existe o no tiene acceso.");
    const response = await db.requestObservationResponse.create({
      data: { organizationId, observationId, authorUserId: actor.userId, body: body.trim() },
      select: { id: true, body: true, createdAt: true },
    });
    await writeAudit(db, {
      organizationId, actorUserId: actor.userId, action: "request.observation.responded",
      entityType: "RequestObservationResponse", entityId: response.id,
      ipAddress: meta.ipAddress, userAgent: meta.userAgent,
      newValues: { observationId, requestId: observation.requestId },
    });
    return response;
  });
}


export async function approveFactoringRequest(
  actor: SessionContext,
  requestId: string,
  meta: { ipAddress: string | null; userAgent: string | null },
) {
  const organizationId = requireCompanyActor(actor);
  requirePermission(actor, "requests.approve");
  return withRls(contextOf(actor), async (db) => {
    const locked = await db.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT id, status FROM "FactoringRequest"
      WHERE id = ${requestId} AND "organizationId" = ${organizationId}
      FOR UPDATE
    `;
    if (locked.length === 0) throw new AppError(404, "request_not_found", "La solicitud no existe o no tiene acceso.");
    if (locked[0].status === "APPROVED") throw new AppError(409, "approval_complete", "La solicitud ya tiene aprobación final.");

    const existing = await db.requestApproval.findMany({
      where: { requestId, organizationId },
      orderBy: { approvalNumber: "asc" },
      select: { id: true, approverUserId: true, approvalNumber: true },
    });
    if (existing.some((item) => item.approverUserId === actor.userId)) {
      throw new AppError(409, "approval_already_recorded", "Este usuario ya registró su aprobación para la solicitud.");
    }
    if (existing.length >= 2) {
      throw new AppError(409, "approval_complete", "La solicitud ya cuenta con las dos aprobaciones independientes.");
    }

    const approvalNumber = existing.length + 1;
    const approval = await db.requestApproval.create({
      data: { organizationId, requestId, approverUserId: actor.userId, approvalNumber },
      include: { approver: { select: { id: true, fullName: true } } },
    });
    const approvalCount = existing.length + 1;
    const updatedRequest = approvalCount === 2
      ? await db.factoringRequest.update({
          where: { id: requestId },
          data: { status: "APPROVED" },
          select: { status: true },
        })
      : null;
    const requestStatus = updatedRequest?.status ?? locked[0].status;
    await writeAudit(db, {
      organizationId, actorUserId: actor.userId, action: "request.approved",
      entityType: "RequestApproval", entityId: approval.id,
      ipAddress: meta.ipAddress, userAgent: meta.userAgent,
      newValues: { requestId, approvalNumber, approvalCount, finalApprovalReached: approvalCount === 2, requestStatus },
    });
    return { approval, approvalCount, requiredApprovals: 2, finalApprovalReached: approvalCount === 2, requestStatus };
  });
}
