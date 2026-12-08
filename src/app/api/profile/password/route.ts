import { passwordHandler } from "@/server/http/handlers";

export function POST(request: Request) {
  return passwordHandler(request);
}
