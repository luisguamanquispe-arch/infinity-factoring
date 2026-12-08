import { redirect } from "next/navigation";
import { getRequestSession } from "@/server/auth/current-session";

export const instant = false;

export default async function HomePage() {
  const session = await getRequestSession();
  redirect(session ? "/inicio" : "/ingreso");
}
