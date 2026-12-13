import type { Realm } from "@generated/prisma/client";

export type PermissionDefinition = {
  code: string;
  description: string;
  realm: Realm;
};

export const PERMISSIONS: PermissionDefinition[] = [
  { code: "platform.organizations.read", description: "Ver organizaciones", realm: "PLATFORM" },
  { code: "platform.organizations.create", description: "Crear organizaciones", realm: "PLATFORM" },
  { code: "platform.organizations.update", description: "Actualizar organizaciones", realm: "PLATFORM" },
  { code: "platform.users.read", description: "Ver usuarios de la plataforma y de las empresas", realm: "PLATFORM" },
  { code: "platform.users.create", description: "Crear usuarios", realm: "PLATFORM" },
  { code: "platform.users.update", description: "Actualizar usuarios", realm: "PLATFORM" },
  { code: "platform.roles.read", description: "Ver roles de plataforma y de empresas", realm: "PLATFORM" },
  { code: "platform.roles.update", description: "Configurar permisos de roles", realm: "PLATFORM" },
  { code: "platform.branches.read", description: "Ver sucursales", realm: "PLATFORM" },
  { code: "platform.branches.manage", description: "Administrar sucursales", realm: "PLATFORM" },
  { code: "platform.audit.read", description: "Consultar auditoría", realm: "PLATFORM" },
  { code: "platform.sessions.revoke", description: "Revocar sesiones", realm: "PLATFORM" },
  { code: "platform.profile.read", description: "Ver el perfil propio", realm: "PLATFORM" },
  { code: "platform.profile.update", description: "Actualizar el perfil propio", realm: "PLATFORM" },
  { code: "organization.users.read", description: "Ver usuarios de la empresa", realm: "ORGANIZATION" },
  { code: "organization.users.create", description: "Crear usuarios de la empresa", realm: "ORGANIZATION" },
  { code: "organization.users.update", description: "Actualizar usuarios de la empresa", realm: "ORGANIZATION" },
  { code: "organization.roles.read", description: "Ver roles de la empresa", realm: "ORGANIZATION" },
  { code: "organization.roles.update", description: "Configurar permisos de la empresa", realm: "ORGANIZATION" },
  { code: "organization.branches.read", description: "Ver sucursales de la empresa", realm: "ORGANIZATION" },
  { code: "organization.branches.manage", description: "Administrar sucursales de la empresa", realm: "ORGANIZATION" },
  { code: "organization.audit.read", description: "Consultar auditoría de la empresa", realm: "ORGANIZATION" },
  { code: "organization.sessions.revoke", description: "Revocar sesiones de la empresa", realm: "ORGANIZATION" },
  { code: "organization.profile.read", description: "Ver el perfil propio", realm: "ORGANIZATION" },
  { code: "organization.profile.update", description: "Actualizar el perfil propio", realm: "ORGANIZATION" },
  { code: "organization.financial_parameters.read", description: "Consultar si existen parámetros financieros", realm: "ORGANIZATION" },
  { code: "organization.customers.read", description: "Consultar clientes de FLUJO FACTORING", realm: "ORGANIZATION" },
  { code: "organization.customers.create", description: "Registrar clientes", realm: "ORGANIZATION" },
  { code: "organization.customers.update", description: "Actualizar clientes", realm: "ORGANIZATION" },
  { code: "organization.requests.read", description: "Consultar solicitudes", realm: "ORGANIZATION" },
  { code: "organization.requests.create", description: "Crear solicitudes", realm: "ORGANIZATION" },
  { code: "organization.requests.update", description: "Gestionar solicitudes", realm: "ORGANIZATION" },
  { code: "organization.requests.approve", description: "Registrar aprobación independiente de solicitudes", realm: "ORGANIZATION" },
  { code: "portal.dashboard.read", description: "Ver el inicio del portal", realm: "CLIENT" },
  { code: "portal.profile.read", description: "Ver el perfil propio", realm: "CLIENT" },
  { code: "portal.profile.update", description: "Actualizar el perfil propio", realm: "CLIENT" },
  { code: "portal.sessions.revoke", description: "Revocar las sesiones propias", realm: "CLIENT" },
  { code: "portal.requests.read", description: "Consultar las solicitudes propias", realm: "CLIENT" },
  { code: "portal.requests.create", description: "Crear solicitudes propias y adjuntar documentos", realm: "CLIENT" },
  { code: "portal.requests.respond", description: "Responder observaciones de solicitudes propias", realm: "CLIENT" },
];

const platformCodes = PERMISSIONS.filter((item) => item.realm === "PLATFORM").map((item) => item.code);
const organizationCodes = PERMISSIONS.filter((item) => item.realm === "ORGANIZATION" && item.code !== "organization.requests.approve").map((item) => item.code);
const portalCodes = PERMISSIONS.filter((item) => item.realm === "CLIENT").map((item) => item.code);

export type RoleTemplate = {
  code: string;
  name: string;
  description: string;
  realm: Realm;
  permissions: string[];
};

export const PLATFORM_ROLE: RoleTemplate = {
  code: "SUPER_ADMIN",
  name: "Administrador de plataforma",
  description: "Administra organizaciones del servicio. No opera la cartera de una empresa.",
  realm: "PLATFORM",
  permissions: platformCodes,
};

export const ORGANIZATION_ROLES: RoleTemplate[] = [
  {
    code: "TENANT_ADMIN",
    name: "Administrador de la empresa",
    description: "Administra usuarios, roles, sucursales y la configuración de su empresa.",
    realm: "ORGANIZATION",
    permissions: organizationCodes,
  },
  {
    code: "GERENTE",
    name: "Gerente",
    description: "Consulta usuarios, sucursales, auditoría y parámetros.",
    realm: "ORGANIZATION",
    permissions: [
      "organization.users.read",
      "organization.roles.read",
      "organization.branches.read",
      "organization.audit.read",
      "organization.profile.read",
      "organization.profile.update",
      "organization.financial_parameters.read",
      "organization.customers.read",
      "organization.customers.create",
      "organization.customers.update",
      "organization.requests.read",
      "organization.requests.create",
      "organization.requests.update",
    ],
  },
  {
    code: "ANALISTA",
    name: "Analista",
    description: "Consulta usuarios, sucursales y parámetros.",
    realm: "ORGANIZATION",
    permissions: [
      "organization.users.read",
      "organization.branches.read",
      "organization.profile.read",
      "organization.profile.update",
      "organization.financial_parameters.read",
      "organization.customers.read",
      "organization.customers.create",
      "organization.customers.update",
      "organization.requests.read",
      "organization.requests.create",
      "organization.requests.update",
    ],
  },
  {
    code: "OPERADOR",
    name: "Operador",
    description: "Consulta sucursales y su perfil.",
    realm: "ORGANIZATION",
    permissions: [
      "organization.branches.read",
      "organization.profile.read",
      "organization.profile.update",
      "organization.customers.read",
      "organization.customers.create",
      "organization.requests.read",
      "organization.requests.create",
    ],
  },
  {
    code: "TESORERIA",
    name: "Tesorería",
    description: "Consulta auditoría, parámetros y su perfil.",
    realm: "ORGANIZATION",
    permissions: [
      "organization.profile.read",
      "organization.profile.update",
      "organization.financial_parameters.read",
      "organization.audit.read",
    ],
  },
  {
    code: "COBRANZAS",
    name: "Cobranzas",
    description: "Consulta sucursales y su perfil.",
    realm: "ORGANIZATION",
    permissions: [
      "organization.profile.read",
      "organization.profile.update",
      "organization.branches.read",
    ],
  },
  {
    code: "CONTADOR",
    name: "Contador",
    description: "Consulta auditoría, parámetros y su perfil.",
    realm: "ORGANIZATION",
    permissions: [
      "organization.profile.read",
      "organization.profile.update",
      "organization.financial_parameters.read",
      "organization.audit.read",
    ],
  },
  {
    code: "AUDITOR",
    name: "Auditor",
    description: "Consulta usuarios, roles, sucursales, auditoría y parámetros, sin modificarlos.",
    realm: "ORGANIZATION",
    permissions: [
      "organization.users.read",
      "organization.roles.read",
      "organization.branches.read",
      "organization.audit.read",
      "organization.financial_parameters.read",
      "organization.profile.read",
    ],
  },
  {
    code: "CLIENTE",
    name: "Cliente",
    description: "Accede a su perfil y gestiona únicamente sus propias solicitudes. No aprueba compras de cartera.",
    realm: "CLIENT",
    permissions: portalCodes,
  },
];

export const REALM_LABEL: Record<Realm, string> = {
  PLATFORM: "Plataforma",
  ORGANIZATION: "Organización",
  CLIENT: "Portal de clientes",
};

export function permissionFor(
  realm: Realm,
  action: "users.read" | "users.create" | "users.update" | "roles.read" | "roles.update" | "branches.read" | "branches.manage" | "audit.read" | "profile.read" | "profile.update" | "organizations.read" | "organizations.create" | "organizations.update" | "sessions.revoke" | "financial_parameters.read" | "customers.read" | "customers.create" | "customers.update" | "requests.read" | "requests.create" | "requests.update" | "requests.approve" | "requests.respond" | "dashboard.read",
): string | null {
  if (realm === "CLIENT") {
    if (action === "profile.read") return "portal.profile.read";
    if (action === "profile.update") return "portal.profile.update";
    if (action === "sessions.revoke") return "portal.sessions.revoke";
    if (action === "dashboard.read") return "portal.dashboard.read";
    if (action === "requests.read") return "portal.requests.read";
    if (action === "requests.create") return "portal.requests.create";
    if (action === "requests.respond") return "portal.requests.respond";
    return null;
  }
  const prefix = realm === "PLATFORM" ? "platform" : "organization";
  if (action === "dashboard.read") return null;
  if (action.startsWith("organizations.") && realm !== "PLATFORM") return null;
  if (action === "financial_parameters.read" && realm !== "ORGANIZATION") return null;
  if (action.startsWith("customers.") || action.startsWith("requests.")) {
    if (realm !== "ORGANIZATION") return null;
  }
  return `${prefix}.${action}`;
}
