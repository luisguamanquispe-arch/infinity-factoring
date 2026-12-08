"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { REALM_LABEL } from "@/modules/identity/catalog";
import type { UserRecord } from "@/modules/identity/user-service";
import { STATUS_LABEL } from "@/lib/format";

type Option = { id: string; name: string; code?: string; scopeKey?: string; organizationId?: string | null };

export function UsersPanel({
  actorRealm,
  users,
  roles,
  branches,
  organizations,
  canCreate,
  canUpdate,
}: {
  actorRealm: "PLATFORM" | "ORGANIZATION" | "CLIENT";
  users: UserRecord[];
  roles: Option[];
  branches: Option[];
  organizations: Option[];
  canCreate: boolean;
  canUpdate: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function create(formData: FormData) {
    setError(null);
    try {
      await api("/api/users", "POST", {
        fullName: formData.get("fullName"),
        email: formData.get("email"),
        password: formData.get("password"),
        realm: formData.get("realm"),
        organizationId: formData.get("organizationId") || undefined,
        branchId: formData.get("branchId") || undefined,
        roleId: formData.get("roleId"),
      });
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo crear el usuario.");
    }
  }

  async function setStatus(user: UserRecord, status: "ACTIVE" | "SUSPENDED") {
    setPendingId(user.id);
    setError(null);
    try {
      await api(`/api/users/${user.id}`, "PATCH", { status });
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el usuario.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="grid gap-6">
      {canCreate ? (
        <form action={create} className="grid gap-3 rounded-xl bg-white p-4 ring-1 ring-[#d5dee6] md:grid-cols-2">
          <h2 className="md:col-span-2 text-base font-semibold">Nuevo usuario</h2>
          <Field name="fullName" label="Nombre" />
          <Field name="email" label="Correo" type="email" />
          <Field name="password" label="Contraseña inicial" type="password" />
          <label className="grid gap-1 text-sm">Ámbito
            <select name="realm" className="h-8 rounded-lg border px-2" defaultValue={actorRealm === "PLATFORM" ? "ORGANIZATION" : "ORGANIZATION"}>
              {actorRealm === "PLATFORM" ? <option value="PLATFORM">Plataforma</option> : null}
              <option value="ORGANIZATION">Organización</option>
              <option value="CLIENT">Portal de clientes</option>
            </select>
          </label>
          {actorRealm === "PLATFORM" ? (
            <label className="grid gap-1 text-sm">Empresa
              <select name="organizationId" className="h-8 rounded-lg border px-2">
                <option value="">Sin empresa</option>
                {organizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          ) : null}
          <label className="grid gap-1 text-sm">Rol
            <select name="roleId" className="h-8 rounded-lg border px-2" required>
              {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Sucursal
            <select name="branchId" className="h-8 rounded-lg border px-2">
              <option value="">Sin sucursal</option>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
          <div className="md:col-span-2"><Button type="submit">Crear usuario</Button></div>
        </form>
      ) : null}
      {error ? <p className="text-sm text-[#8e2f2f]">{error}</p> : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nombre</TableHead>
            <TableHead>Correo</TableHead>
            <TableHead>Ámbito</TableHead>
            <TableHead>Rol</TableHead>
            <TableHead>Estado</TableHead>
            {canUpdate ? <TableHead>Acción</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id}>
              <TableCell>{user.fullName}</TableCell>
              <TableCell>{user.email}</TableCell>
              <TableCell>{REALM_LABEL[user.realm]}</TableCell>
              <TableCell>{user.roleName ?? "Sin rol"}</TableCell>
              <TableCell>{STATUS_LABEL[user.status]}</TableCell>
              {canUpdate ? (
                <TableCell>
                  <ConfirmStatus user={user} pending={pendingId === user.id} onConfirm={setStatus} />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Field({ name, label, type = "text" }: { name: string; label: string; type?: string }) {
  return (
    <div className="grid gap-1">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} required />
    </div>
  );
}

function ConfirmStatus({
  user,
  pending,
  onConfirm,
}: {
  user: UserRecord;
  pending: boolean;
  onConfirm: (user: UserRecord, status: "ACTIVE" | "SUSPENDED") => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const next = user.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>{next === "SUSPENDED" ? "Suspender" : "Reactivar"}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{next === "SUSPENDED" ? "Suspender usuario" : "Reactivar usuario"}</DialogTitle>
            <DialogDescription>Esta acción queda registrada en la auditoría.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button disabled={pending} onClick={() => onConfirm(user, next).then(() => setOpen(false))}>Confirmar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
