import { loginHandler } from "@/server/http/handlers";

export function POST(request: Request) {
  return loginHandler(request);
}
