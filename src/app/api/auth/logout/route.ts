import { logoutHandler } from "@/server/http/handlers";

export function POST(request: Request) {
  return logoutHandler(request);
}
