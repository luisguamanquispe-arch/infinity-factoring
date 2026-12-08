import type { Db } from "@/server/db/rls";

const secretKey = /password|token|secret/i;

export function publicAuditValues(value: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!value) return null;
  const clean: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (secretKey.test(key)) continue;
    clean[key] = item;
  }
  return clean;
}

export async function writeAudit(
  db: Db,
  entry: {
    organizationId: string | null;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    ipAddress: string | null;
    userAgent: string | null;
    previousValues?: Record<string, unknown> | null;
    newValues?: Record<string, unknown> | null;
  },
): Promise<void> {
  const previous = JSON.stringify(publicAuditValues(entry.previousValues));
  const next = JSON.stringify(publicAuditValues(entry.newValues));
  await db.$executeRaw`
    SELECT app_write_audit(
      ${entry.organizationId},
      ${entry.actorUserId},
      ${entry.action},
      ${entry.entityType},
      ${entry.entityId},
      ${entry.ipAddress},
      ${entry.userAgent},
      CAST(${previous} AS jsonb),
      CAST(${next} AS jsonb)
    )
  `;
}
