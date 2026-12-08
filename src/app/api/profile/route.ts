import { profileHandler } from "@/server/http/handlers";

export function GET(request: Request) {
  return profileHandler(request);
}

export function PATCH(request: Request) {
  return profileHandler(request);
}
