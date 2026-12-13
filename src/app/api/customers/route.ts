import { customersHandler } from "@/server/http/handlers";

export function GET(request: Request) {
  return customersHandler(request);
}

export function POST(request: Request) {
  return customersHandler(request);
}
