import { Denied } from "@/components/app-shell";
import { UsersPanel } from "@/components/users-panel";
import { listBranches, listOrganizations } from "@/modules/organization/service";
import { listRoles, listUsers } from "@/modules/identity/user-service";
import { orDenied } from "@/server/http/guard";
import { getRequestSession } from "@/server/auth/current-session";

export const instant = false;

export default async function UsersPage() {
  const session = await getRequestSession();
  if (!session) return null;
  const loaded = await orDenied(async () => {
    const users = await listUsers(session);
    const roles = session.permissions.some((code) => code.endsWith(".roles.read")) ? await listRoles(session) : [];
    const branches = session.permissions.some((code) => code.endsWith(".branches.read")) ? await listBranches(session) : [];
    const organizations = session.permissions.includes("platform.organizations.read") ? await listOrganizations(session) : [];
    return { users, roles, branches, organizations };
  }, [403, 404]);
  if (loaded.denied) return <Denied />;
  const { users, roles, branches, organizations } = loaded.value;
  return (
    <section>
      <h1 className="text-2xl font-semibold">Usuarios</h1>
      <div className="mt-6">
        <UsersPanel
          actorRealm={session.realm}
          users={users}
          roles={roles.map((role) => ({ id: role.id, name: role.name, code: role.code, scopeKey: role.scopeKey }))}
          branches={branches.map((branch) => ({ id: branch.id, name: `${branch.organization.legalName} · ${branch.name}`, organizationId: branch.organizationId }))}
          organizations={organizations.map((organization) => ({ id: organization.id, name: organization.legalName }))}
          canCreate={session.permissions.some((code) => code.endsWith(".users.create"))}
          canUpdate={session.permissions.some((code) => code.endsWith(".users.update"))}
        />
      </div>
    </section>
  );
}
