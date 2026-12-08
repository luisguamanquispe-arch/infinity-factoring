import { Denied } from "@/components/app-shell";
import { RolesPanel } from "@/components/roles-panel";
import { listAssignablePermissions, listRoles } from "@/modules/identity/user-service";
import { orDenied } from "@/server/http/guard";
import { getRequestSession } from "@/server/auth/current-session";

export const instant = false;

export default async function RolesPage() {
  const session = await getRequestSession();
  if (!session) return null;
  const loaded = await orDenied(() => Promise.all([listRoles(session), listAssignablePermissions(session)]));
  if (loaded.denied) return <Denied />;
  const [roles, permissions] = loaded.value;
  return (
    <section>
      <h1 className="text-2xl font-semibold">Roles y permisos</h1>
      <p className="mt-2 max-w-3xl text-sm text-[#5c6b7a]">Los permisos se asignan por rol. Un rol solo acepta permisos de su ámbito.</p>
      <div className="mt-6">
        <RolesPanel
          roles={roles}
          permissions={permissions}
          canUpdate={session.permissions.some((code) => code.endsWith(".roles.update"))}
        />
      </div>
    </section>
  );
}
