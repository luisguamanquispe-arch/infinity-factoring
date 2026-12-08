import { Denied } from "@/components/app-shell";
import { ProfilePanel } from "@/components/profile-panel";
import { listOwnSessions } from "@/modules/identity/auth-service";
import { orDenied } from "@/server/http/guard";
import { getRequestSession } from "@/server/auth/current-session";

export const instant = false;

export default async function ProfilePage() {
  const session = await getRequestSession();
  if (!session) return null;
  const canRead = session.permissions.some((code) => code.endsWith(".profile.read"));
  if (!canRead) return <Denied />;
  const loaded = await orDenied(() => listOwnSessions(session));
  if (loaded.denied) return <Denied />;
  return (
    <section>
      <h1 className="text-2xl font-semibold">Perfil</h1>
      <div className="mt-6">
        <ProfilePanel
          profile={{
            fullName: session.fullName,
            email: session.email,
            realm: session.realm,
            organizationName: session.organizationName,
          }}
          sessions={loaded.value.map((item) => ({
            ...item,
            createdAt: item.createdAt.toISOString(),
            lastSeenAt: item.lastSeenAt.toISOString(),
          }))}
          currentSessionId={session.sessionId}
          canUpdate={session.permissions.some((code) => code.endsWith(".profile.update"))}
        />
      </div>
    </section>
  );
}
