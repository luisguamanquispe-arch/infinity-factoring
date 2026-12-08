import { organizationHandler } from "@/server/http/handlers";

export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return context.params.then(({ id }) => organizationHandler(request, id));
}
