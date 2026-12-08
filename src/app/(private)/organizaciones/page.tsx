import { Denied } from "@/components/app-shell";
import { OrganizationsPanel } from "@/components/organization-panels";
import { listOrganizations } from "@/modules/organization/service";
import { orDenied } from "@/server/http/guard";
import { getRequestSession } from "@/server/auth/current-session";

export const instant = false;

export default async function OrganizationsPage() {
  const session = await getRequestSession();
  if (!session) return null;
  const loaded = await orDenied(() => listOrganizations(session));
  if (loaded.denied) return <Denied />;
  const organizations = loaded.value;
  return (
    <section>
      <h1 className="text-2xl font-semibold">Organizaciones</h1>
      <p className="mt-2 text-sm text-[#5c6b7a]">Cada empresa ve únicamente su información. Esta pantalla pertenece al ámbito de plataforma.</p>
      <div className="mt-6">
        <OrganizationsPanel
          organizations={organizations}
          canCreate={session.permissions.includes("platform.organizations.create")}
          canUpdate={session.permissions.includes("platform.organizations.update")}
        />
      </div>
    </section>
  );
}
