import { usersHandler } from "@/server/http/handlers";

export function GET(request: Request) {
  return usersHandler(request);
}

export function POST(request: Request) {
  return usersHandler(request);
}
