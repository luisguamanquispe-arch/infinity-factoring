import { revokeHandler } from "@/server/http/handlers";

export function POST(request: Request) {
  return revokeHandler(request);
}
