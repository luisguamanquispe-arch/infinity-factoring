import { requestApprovalHandler } from "@/server/http/handlers";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return requestApprovalHandler(request, id);
}
