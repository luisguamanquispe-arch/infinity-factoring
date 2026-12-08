import { sessionHandler } from "@/server/http/handlers";

export function GET(request: Request) {
  return sessionHandler(request);
}
