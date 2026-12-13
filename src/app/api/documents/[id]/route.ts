export const runtime = "nodejs";

import { documentDownloadHandler } from "@/server/http/handlers";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return documentDownloadHandler(request, id);
}
