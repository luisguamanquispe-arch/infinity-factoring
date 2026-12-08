import { branchesHandler } from "@/server/http/handlers";

export function GET(request: Request) {
  return branchesHandler(request);
}

export function POST(request: Request) {
  return branchesHandler(request);
}
