import { organizationsHandler } from "@/server/http/handlers";

export function GET(request: Request) {
  return organizationsHandler(request);
}

export function POST(request: Request) {
  return organizationsHandler(request);
}
