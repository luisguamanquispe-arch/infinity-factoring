import { Denied } from "@/components/app-shell";
import { BranchesPanel } from "@/components/organization-panels";
import { listBranches, listOrganizations } from "@/modules/organization/service";
import { orDenied } from "@/server/http/guard";
import { getRequestSession } from "@/server/auth/current-session";

export const instant = false;

export default async function BranchesPage() {
  const session = await getRequestSession();
  if (!session) return null;
  const loaded = await orDenied(async () => {
    const branches = await listBranches(session);
    const organizations = session.realm === "PLATFORM" ? await listOrganizations(session) : [];
    return { branches, organizations };
  });
  if (loaded.denied) return <Denied />;
  const { branches, organizations } = loaded.value;
  return (
    <section>
      <h1 className="text-2xl font-semibold">Sucursales</h1>
      <div className="mt-6">
        <BranchesPanel
          branches={branches}
          organizations={organizations.map((organization) => ({ id: organization.id, name: organization.legalName }))}
          actorRealm={session.realm}
          canManage={session.permissions.some((code) => code.endsWith(".branches.manage"))}
        />
      </div>
    </section>
  );
}
