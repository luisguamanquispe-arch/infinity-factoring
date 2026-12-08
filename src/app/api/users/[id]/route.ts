import { userHandler } from "@/server/http/handlers";

export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return context.params.then(({ id }) => userHandler(request, id));
}

export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return context.params.then(({ id }) => userHandler(request, id));
}
