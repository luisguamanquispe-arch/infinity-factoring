import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getRequestSession } from "@/server/auth/current-session";

export const instant = false;

export default async function PrivateLayout({ children }: { children: React.ReactNode }) {
  const session = await getRequestSession();
  if (!session) redirect("/ingreso");
  return <AppShell session={session}>{children}</AppShell>;
}
