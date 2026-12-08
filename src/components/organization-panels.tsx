"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { STATUS_LABEL } from "@/lib/format";

export function OrganizationsPanel({
  organizations,
  canCreate,
  canUpdate,
}: {
  organizations: { id: string; legalName: string; slug: string; representativeName: string | null; status: string; isDevelopmentBootstrap: boolean; _count: { users: number; branches: number } }[];
  canCreate: boolean;
  canUpdate: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function create(formData: FormData) {
    setError(null);
    try {
      await api("/api/organizations", "POST", {
        legalName: formData.get("legalName"),
        slug: formData.get("slug"),
        tradeName: formData.get("tradeName"),
        representativeName: formData.get("representativeName"),
      });
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo crear la organización.");
    }
  }

  async function suspend(organization: { id: string; legalName: string; status: string }) {
    const status = organization.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    if (!window.confirm(`${status === "SUSPENDED" ? "Suspender" : "Activar"} ${organization.legalName}?`)) return;
    await api(`/api/organizations/${organization.id}`, "PATCH", { legalName: organization.legalName, status });
    router.refresh();
  }

  return (
    <div className="grid gap-6">
      {canCreate ? (
        <form action={create} className="grid gap-3 rounded-xl bg-white p-4 ring-1 ring-[#d5dee6] md:grid-cols-2">
          <h2 className="md:col-span-2 font-semibold">Nueva organización</h2>
          <div className="grid gap-1"><Label htmlFor="legalName">Razón social</Label><Input id="legalName" name="legalName" required /></div>
          <div className="grid gap-1"><Label htmlFor="slug">Identificador</Label><Input id="slug" name="slug" required /></div>
          <div className="grid gap-1"><Label htmlFor="tradeName">Nombre comercial</Label><Input id="tradeName" name="tradeName" /></div>
          <div className="grid gap-1"><Label htmlFor="representativeName">Representante</Label><Input id="representativeName" name="representativeName" /></div>
          <div className="md:col-span-2"><Button type="submit">Crear organización</Button></div>
        </form>
      ) : null}
      {error ? <p className="text-sm text-[#8e2f2f]">{error}</p> : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Razón social</TableHead>
            <TableHead>Identificador</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Usuarios</TableHead>
            {canUpdate ? <TableHead>Acción</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {organizations.map((organization) => (
            <TableRow key={organization.id}>
              <TableCell>
                {organization.legalName}
                {organization.isDevelopmentBootstrap ? <span className="ml-2 text-xs text-[#5c6b7a]">Arranque de desarrollo</span> : null}
              </TableCell>
              <TableCell>{organization.slug}</TableCell>
              <TableCell>{STATUS_LABEL[organization.status]}</TableCell>
              <TableCell>{organization._count.users}</TableCell>
              {canUpdate ? <TableCell><Button variant="outline" size="sm" onClick={() => suspend(organization)}>{organization.status === "ACTIVE" ? "Suspender" : "Activar"}</Button></TableCell> : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function BranchesPanel({
  branches,
  organizations,
  actorRealm,
  canManage,
}: {
  branches: { id: string; name: string; code: string; status: string; organization: { legalName: string } }[];
  organizations: { id: string; name: string }[];
  actorRealm: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function create(formData: FormData) {
    setError(null);
    try {
      await api("/api/branches", "POST", {
        name: formData.get("name"),
        code: formData.get("code"),
        address: formData.get("address"),
        phone: formData.get("phone"),
        organizationId: formData.get("organizationId") || undefined,
      });
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo crear la sucursal.");
    }
  }

  return (
    <div className="grid gap-6">
      {canManage ? (
        <form action={create} className="grid gap-3 rounded-xl bg-white p-4 ring-1 ring-[#d5dee6] md:grid-cols-2">
          <h2 className="md:col-span-2 font-semibold">Nueva sucursal</h2>
          <div className="grid gap-1"><Label htmlFor="name">Nombre</Label><Input id="name" name="name" required /></div>
          <div className="grid gap-1"><Label htmlFor="code">Código</Label><Input id="code" name="code" required /></div>
          <div className="grid gap-1"><Label htmlFor="address">Dirección</Label><Input id="address" name="address" /></div>
          <div className="grid gap-1"><Label htmlFor="phone">Teléfono</Label><Input id="phone" name="phone" /></div>
          {actorRealm === "PLATFORM" ? (
            <label className="grid gap-1 text-sm md:col-span-2">Empresa
              <select name="organizationId" className="h-8 rounded-lg border px-2" required>
                {organizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          ) : null}
          <div className="md:col-span-2"><Button type="submit">Crear sucursal</Button></div>
        </form>
      ) : null}
      {error ? <p className="text-sm text-[#8e2f2f]">{error}</p> : null}
      <Table>
        <TableHeader><TableRow><TableHead>Empresa</TableHead><TableHead>Código</TableHead><TableHead>Nombre</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader>
        <TableBody>
          {branches.map((branch) => (
            <TableRow key={branch.id}>
              <TableCell>{branch.organization.legalName}</TableCell>
              <TableCell>{branch.code}</TableCell>
              <TableCell>{branch.name}</TableCell>
              <TableCell>{STATUS_LABEL[branch.status]}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
