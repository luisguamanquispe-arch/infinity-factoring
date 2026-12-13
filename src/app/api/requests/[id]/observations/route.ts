import { requestObservationsHandler } from "@/server/http/handlers";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return requestObservationsHandler(request, id);
}
