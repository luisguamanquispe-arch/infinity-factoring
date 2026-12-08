import { resetHandler } from "@/server/http/handlers";

export function POST(request: Request) {
  return resetHandler(request);
}
