import { rolesHandler } from "@/server/http/handlers";

export function GET(request: Request) {
  return rolesHandler(request);
}
