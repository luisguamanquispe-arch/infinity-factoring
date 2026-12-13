import { z } from "zod";
import {
  changeOwnPassword,
  deliveryFromEnv,
  listOwnSessions,
  login,
  logout,
  requestPasswordReset,
  resetPassword,
  resolveSession,
  revokeSession,
} from "@/modules/identity/auth-service";
import {
  branchSchema,
  branchUpdateSchema,
  changePasswordSchema,
  customerCreateSchema,
  requestCreateSchema,
  requestObservationSchema,
  forgotSchema,
  loginSchema,
  organizationUpdateSchema,
  profileSchema,
  resetSchema,
  rolePermissionsSchema,
  userCreateSchema,
  userUpdateSchema,
} from "@/modules/identity/schemas";
import type { SessionContext } from "@/modules/identity/types";
import { createUser, getUser, listAssignablePermissions, listRoles, listUsers, updateOwnProfile, updateRolePermissions, updateUser } from "@/modules/identity/user-service";
import { createBranch, listBranches, listOrganizations, updateBranch, updateOrganization } from "@/modules/organization/service";
import { createCustomer, createFactoringRequest, createRequestDocument, createRequestObservation, respondToRequestObservation, approveFactoringRequest, getRequestDocument, listCustomers, listFactoringRequests } from "@/modules/factoring/service";
import { readPrivateUpload } from "@/modules/factoring/private-storage";
import { clearSessionCookie, readCookie, SESSION_COOKIE, sessionCookie } from "@/server/auth/cookies";
import { AppError, toErrorResponse } from "@/server/http/errors";
import { assertMutationOrigin, readJson, requestMeta } from "@/server/http/request";

function json(data: unknown, status = 200, cookie?: string): Response {
  const response = Response.json(data, { status });
  response.headers.set("Cache-Control", "no-store");
  if (cookie) response.headers.append("Set-Cookie", cookie);
  return response;
}

async function handle(request: Request, fn: () => Promise<Response>): Promise<Response> {
  try {
    assertMutationOrigin(request);
    return await fn();
  } catch (error) {
    return toErrorResponse(error);
  }
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError(400, "validation", result.error.issues[0]?.message ?? "Los datos no son válidos.");
  }
  return result.data;
}

const MAX_MULTIPART_BYTES = 11 * 1024 * 1024;

export async function readLimitedMultipart(request: Request): Promise<FormData> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(contentType)) {
    throw new AppError(415, "content_type", "El contenido debe ser multipart/form-data.");
  }
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength)) {
      throw new AppError(400, "invalid_content_length", "El tamaño de la solicitud no es válido.");
    }
    const declaredBytes = Number(declaredLength);
    if (!Number.isSafeInteger(declaredBytes) || declaredBytes < 0) {
      throw new AppError(400, "invalid_content_length", "El tamaño de la solicitud no es válido.");
    }
    if (declaredBytes > MAX_MULTIPART_BYTES) {
      throw new AppError(413, "request_too_large", "La solicitud supera el tamaño máximo permitido para adjuntar un archivo.");
    }
  }

  if (!request.body) throw new AppError(400, "file_required", "Seleccione un archivo para adjuntar.");
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_MULTIPART_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new AppError(413, "request_too_large", "La solicitud supera el tamaño máximo permitido para adjuntar un archivo.");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  const multipartBody = Buffer.concat(chunks, totalBytes);
  try {
    return await new Response(multipartBody, { headers: { "Content-Type": contentType } }).formData();
  } catch {
    throw new AppError(400, "invalid_multipart", "El formulario de carga no tiene un formato válido.");
  }
}

export async function currentActor(request: Request): Promise<SessionContext> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) throw new AppError(401, "unauthenticated", "Debe iniciar sesión.");
  const actor = await resolveSession(token);
  if (!actor) throw new AppError(401, "session_expired", "La sesión no es válida o expiró.");
  return actor;
}

export function loginHandler(request: Request) {
  return handle(request, async () => {
    const body = parse(loginSchema, await readJson(request));
    const result = await login({ ...body, ...requestMeta(request) });
    return json({ user: result.user }, 200, sessionCookie(result.token, result.maxAge));
  });
}

export function logoutHandler(request: Request) {
  return handle(request, async () => {
    await logout(readCookie(request, SESSION_COOKIE), requestMeta(request));
    return json({ ok: true }, 200, clearSessionCookie());
  });
}

export function forgotHandler(request: Request) {
  return handle(request, async () => {
    const body = parse(forgotSchema, await readJson(request));
    await requestPasswordReset({ ...body, ...requestMeta(request) }, deliveryFromEnv());
    return json({
      message: "Si el correo está registrado, enviaremos instrucciones para restablecer la contraseña.",
    });
  });
}

export function resetHandler(request: Request) {
  return handle(request, async () => {
    const body = parse(resetSchema, await readJson(request));
    await resetPassword({ ...body, ...requestMeta(request) });
    return json({ message: "La contraseña fue actualizada. Inicie sesión con la nueva contraseña." });
  });
}

export function sessionHandler(request: Request) {
  return handle(request, async () => json({ user: publicActor(await currentActor(request)) }));
}

export function revokeHandler(request: Request) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    const body = parse(z.object({ sessionId: z.string().min(1) }), await readJson(request));
    await revokeSession(actor, body.sessionId, requestMeta(request));
    const cookie = body.sessionId === actor.sessionId ? clearSessionCookie() : undefined;
    return json({ ok: true }, 200, cookie);
  });
}

function publicActor(actor: SessionContext) {
  return {
    id: actor.userId,
    fullName: actor.fullName,
    email: actor.email,
    realm: actor.realm,
    organizationId: actor.organizationId,
    organizationName: actor.organizationName,
    permissions: actor.permissions,
  };
}

export function usersHandler(request: Request) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method === "GET") return json({ users: await listUsers(actor) });
    const body = parse(userCreateSchema, await readJson(request));
    const user = await createUser(actor, body, requestMeta(request));
    return json({ user }, 201);
  });
}

export function userHandler(request: Request, userId: string) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method === "GET") return json({ user: await getUser(actor, userId) });
    const body = parse(userUpdateSchema, await readJson(request));
    const user = await updateUser(actor, userId, body, requestMeta(request));
    return json({ user });
  });
}

export function rolesHandler(request: Request) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    const [roles, permissions] = await Promise.all([listRoles(actor), listAssignablePermissions(actor)]);
    return json({ roles, permissions });
  });
}

export function rolePermissionsHandler(request: Request, roleId: string) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    const body = parse(rolePermissionsSchema, await readJson(request));
    await updateRolePermissions(actor, roleId, body.permissionCodes, requestMeta(request));
    return json({ ok: true });
  });
}

export function organizationsHandler(request: Request) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method === "GET") return json({ organizations: await listOrganizations(actor) });
    throw new AppError(409, "single_company", "INFINITY FACTORING está configurado exclusivamente para FLUJO FACTORING S.A.; no se permite crear otras organizaciones.");
  });
}

export function organizationHandler(request: Request, organizationId: string) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    const body = parse(organizationUpdateSchema, await readJson(request));
    await updateOrganization(actor, organizationId, body, requestMeta(request));
    return json({ ok: true });
  });
}

export function branchesHandler(request: Request) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method === "GET") return json({ branches: await listBranches(actor) });
    const body = parse(branchSchema, await readJson(request));
    const branch = await createBranch(actor, body, requestMeta(request));
    return json({ branch }, 201);
  });
}

export function branchHandler(request: Request, branchId: string) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    const body = parse(branchUpdateSchema, await readJson(request));
    await updateBranch(actor, branchId, body, requestMeta(request));
    return json({ ok: true });
  });
}

export function profileHandler(request: Request) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method === "GET") {
      return json({ profile: publicActor(actor), sessions: await listOwnSessions(actor) });
    }
    const body = parse(profileSchema, await readJson(request));
    await updateOwnProfile(actor, body.fullName, requestMeta(request));
    return json({ ok: true });
  });
}

export function passwordHandler(request: Request) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    const body = parse(changePasswordSchema, await readJson(request));
    await changeOwnPassword(actor, { ...body, ...requestMeta(request) });
    return json({ ok: true }, 200, clearSessionCookie());
  });
}

export function customersHandler(request: Request) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method === "GET") return json({ customers: await listCustomers(actor) });
    const body = parse(customerCreateSchema, await readJson(request));
    const customer = await createCustomer(actor, body, requestMeta(request));
    return json({ customer }, 201);
  });
}

export function factoringRequestsHandler(request: Request) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method === "GET") return json({ requests: await listFactoringRequests(actor) });
    const body = parse(requestCreateSchema, await readJson(request));
    const factoringRequest = await createFactoringRequest(actor, body, requestMeta(request));
    return json({ request: factoringRequest }, 201);
  });
}


export function requestDocumentsHandler(request: Request, requestId: string) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method !== "POST") throw new AppError(405, "method_not_allowed", "Método no permitido.");
    // Lee el cuerpo multipart con límite real, incluso si no viene Content-Length.
    const form = await readLimitedMultipart(request);
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError(400, "file_required", "Seleccione un archivo para adjuntar.");
    const document = await createRequestDocument(actor, requestId, file, requestMeta(request));
    return json({ document }, 201);
  });
}

export function documentDownloadHandler(request: Request, documentId: string) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method !== "GET") throw new AppError(405, "method_not_allowed", "Método no permitido.");
    const document = await getRequestDocument(actor, documentId, requestMeta(request));
    const bytes = await readPrivateUpload(document.storageKey);
    const body = new Uint8Array(bytes.byteLength);
    body.set(bytes);
    return new Response(body, {
      headers: {
        "Content-Type": document.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(document.originalName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}


export function requestObservationsHandler(request: Request, requestId: string) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method !== "POST") throw new AppError(405, "method_not_allowed", "Método no permitido.");
    const body = parse(requestObservationSchema, await readJson(request));
    const observation = await createRequestObservation(actor, requestId, body.body, requestMeta(request));
    return json({ observation }, 201);
  });
}

export function observationResponsesHandler(request: Request, observationId: string) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method !== "POST") throw new AppError(405, "method_not_allowed", "Método no permitido.");
    const body = parse(requestObservationSchema, await readJson(request));
    const response = await respondToRequestObservation(actor, observationId, body.body, requestMeta(request));
    return json({ response }, 201);
  });
}


export function requestApprovalHandler(request: Request, requestId: string) {
  return handle(request, async () => {
    const actor = await currentActor(request);
    if (request.method !== "POST") throw new AppError(405, "method_not_allowed", "Método no permitido.");
    const result = await approveFactoringRequest(actor, requestId, requestMeta(request));
    return json(result, 201);
  });
}
