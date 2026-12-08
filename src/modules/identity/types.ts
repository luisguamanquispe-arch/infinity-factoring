import type { Realm } from "@generated/prisma/client";

export type SessionScope = "self" | "organization" | "platform";

export type SessionContext = {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  realm: Realm;
  organizationId: string | null;
  organizationName: string | null;
  branchId: string | null;
  permissions: string[];
  sessionScope: SessionScope;
};

export type PublicUser = {
  id: string;
  fullName: string;
  email: string;
  realm: Realm;
  organizationName: string | null;
};

export function sessionScopeFor(realm: Realm, permissions: string[]): SessionScope {
  if (realm === "PLATFORM" && permissions.includes("platform.sessions.revoke")) return "platform";
  if (realm === "ORGANIZATION" && permissions.includes("organization.sessions.revoke")) return "organization";
  return "self";
}
