import Link from "next/link";
import { LogoutButton } from "@/components/logout-button";
import { REALM_LABEL } from "@/modules/identity/catalog";
import type { SessionContext } from "@/modules/identity/types";

const LINKS = [
  { href: "/inicio", label: "Inicio", allow: () => true },
  { href: "/usuarios", label: "Usuarios", allow: (session: SessionContext) => session.permissions.some((code) => code.endsWith(".users.read")) },
  { href: "/roles", label: "Roles", allow: (session: SessionContext) => session.permissions.some((code) => code.endsWith(".roles.read")) },
  { href: "/organizaciones", label: "Organizaciones", allow: (session: SessionContext) => session.permissions.includes("platform.organizations.read") },
  { href: "/sucursales", label: "Sucursales", allow: (session: SessionContext) => session.permissions.some((code) => code.endsWith(".branches.read")) },
  { href: "/clientes", label: "Clientes", allow: (session: SessionContext) => session.permissions.includes("organization.customers.read") },
  { href: "/solicitudes", label: "Solicitudes", allow: (session: SessionContext) => session.permissions.includes("organization.requests.read") || session.permissions.includes("portal.requests.read") },
  { href: "/perfil", label: "Perfil", allow: (session: SessionContext) => session.permissions.some((code) => code.endsWith(".profile.read")) },
];

export function AppShell({ session, children }: { session: SessionContext; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f3f5f7] text-[#13202e] md:grid md:grid-cols-[240px_1fr]">
      <aside className="flex flex-col bg-[#0e1c2b] text-[#e7edf2] md:min-h-screen">
        <div className="border-b border-white/10 px-5 py-6">
          <p className="text-[11px] tracking-[0.22em] text-[#c4a46a]">INFINITY</p>
          <p className="mt-1 text-lg font-semibold">Factoring</p>
          <p className="mt-2 text-xs font-medium tracking-wide text-white/80">FLUJO FACTORING S.A.</p>
          <p className="mt-3 text-xs text-white/70">{REALM_LABEL[session.realm]}</p>
          <p className="text-sm">{session.organizationName ?? "FLUJO FACTORING S.A."}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 py-4 md:flex-col">
          {LINKS.filter((link) => link.allow(session)).map((link) => (
            <Link key={link.href} href={link.href} className="rounded-md px-3 py-2 text-sm hover:bg-white/10">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/10 p-4">
          <p className="mb-3 text-sm">{session.fullName}</p>
          <LogoutButton />
        </div>
      </aside>
      <div className="min-w-0 px-4 py-6 md:px-8">{children}</div>
    </div>
  );
}

export function Denied() {
  return (
    <section className="rounded-xl bg-white p-6 ring-1 ring-[#d5dee6]">
      <h1 className="text-xl font-semibold">Sin permiso</h1>
      <p className="mt-2 text-sm text-[#5c6b7a]">Su usuario no tiene permiso para ver esta sección.</p>
    </section>
  );
}
