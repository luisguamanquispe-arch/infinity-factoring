import "server-only";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { resolveSession } from "@/modules/identity/auth-service";
import { SESSION_COOKIE } from "@/server/auth/cookies";

export async function getRequestSession() {
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return resolveSession(token);
}
