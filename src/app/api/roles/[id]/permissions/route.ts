import { rolePermissionsHandler } from "@/server/http/handlers";

export function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  return context.params.then(({ id }) => rolePermissionsHandler(request, id));
}
