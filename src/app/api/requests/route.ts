import { factoringRequestsHandler } from "@/server/http/handlers";

export function GET(request: Request) {
  return factoringRequestsHandler(request);
}

export function POST(request: Request) {
  return factoringRequestsHandler(request);
}
