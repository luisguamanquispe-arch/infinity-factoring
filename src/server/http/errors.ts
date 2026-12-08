export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function toErrorResponse(error: unknown): Response {
  const appError = error instanceof AppError ? error : new AppError(500, "internal_error", "No se pudo completar la operación.");
  if (!(error instanceof AppError)) {
    console.error(error);
  }
  return Response.json(
    { error: { code: appError.code, message: appError.message } },
    { status: appError.status, headers: { "Cache-Control": "no-store" } },
  );
}
