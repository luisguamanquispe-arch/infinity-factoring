import { getConfig } from "@/server/config";
import { AppError } from "@/server/http/errors";

export function assertMutationOrigin(request: Request): void {
  if (request.method === "GET" || request.method === "HEAD") return;
  if (request.headers.get("origin") !== getConfig().APP_ORIGIN) {
    throw new AppError(403, "origin", "El origen de la solicitud no está autorizado.");
  }
}

export function requestMeta(request: Request): { ipAddress: string | null; userAgent: string | null } {
  const forwarded =
    getConfig().TRUST_PROXY === "true" ? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() : "";
  return {
    ipAddress: forwarded || null,
    userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
  };
}

export async function readJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new AppError(415, "content_type", "El contenido debe ser JSON.");
  }
  try {
    return await request.json();
  } catch {
    throw new AppError(400, "invalid_json", "El cuerpo de la solicitud no es JSON válido.");
  }
}
