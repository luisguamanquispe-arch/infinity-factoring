"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

export function RolesPanel({
  roles,
  permissions,
  canUpdate,
}: {
  roles: { id: string; code: string; name: string; description: string | null; permissions: { code: string }[] }[];
  permissions: { code: string; description: string; realm: string }[];
  canUpdate: boolean;
}) {
  return (
    <div className="grid gap-4">
      {roles.map((role) => (
        <RoleCard key={role.id} role={role} permissions={permissions} canUpdate={canUpdate} />
      ))}
    </div>
  );
}

function RoleCard({
  role,
  permissions,
  canUpdate,
}: {
  role: { id: string; code: string; name: string; description: string | null; permissions: { code: string }[] };
  permissions: { code: string; description: string; realm: string }[];
  canUpdate: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(new Set(role.permissions.map((item) => item.code)));
  const [error, setError] = useState<string | null>(null);
  const realm = role.code === "SUPER_ADMIN" ? "PLATFORM" : role.code === "CLIENTE" ? "CLIENT" : "ORGANIZATION";
  const relevant = permissions.filter((permission) => permission.realm === realm);

  async function save() {
    setError(null);
    try {
      await api(`/api/roles/${role.id}/permissions`, "PUT", { permissionCodes: [...selected] });
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar.");
    }
  }

  return (
    <article className="rounded-xl bg-white p-4 ring-1 ring-[#d5dee6]">
      <h2 className="font-semibold">{role.name}</h2>
      <p className="mt-1 text-sm text-[#5c6b7a]">{role.description}</p>
      <div className="mt-4 grid gap-2 md:grid-cols-2">
        {relevant.map((permission) => (
          <label key={permission.code} className="flex items-start gap-2 text-sm">
            <Checkbox
              checked={selected.has(permission.code)}
              disabled={!canUpdate}
              onCheckedChange={(checked) => {
                const next = new Set(selected);
                if (checked) next.add(permission.code);
                else next.delete(permission.code);
                setSelected(next);
              }}
            />
            <span>
              <span className="block">{permission.description}</span>
              <span className="text-xs text-[#5c6b7a]">{permission.code}</span>
            </span>
          </label>
        ))}
      </div>
      {error ? <p className="mt-3 text-sm text-[#8e2f2f]">{error}</p> : null}
      {canUpdate ? <Button className="mt-4" onClick={save}>Guardar permisos</Button> : null}
    </article>
  );
}
