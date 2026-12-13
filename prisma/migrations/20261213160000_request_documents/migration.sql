-- Expediente digital: metadatos y control de acceso para archivos privados.
CREATE TABLE "RequestDocument" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "uploadedByUserId" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RequestDocument_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RequestDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestDocument_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "FactoringRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestDocument_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestDocument_sizeBytes_check" CHECK ("sizeBytes" > 0 AND "sizeBytes" <= 10485760)
);
CREATE UNIQUE INDEX "RequestDocument_storageKey_key" ON "RequestDocument"("storageKey");
CREATE INDEX "RequestDocument_org_request_created_idx" ON "RequestDocument"("organizationId", "requestId", "createdAt");
CREATE INDEX "RequestDocument_uploadedByUserId_idx" ON "RequestDocument"("uploadedByUserId");

ALTER TABLE "RequestDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RequestDocument" FORCE ROW LEVEL SECURITY;

CREATE POLICY request_document_select ON "RequestDocument" FOR SELECT USING (
  "organizationId" = nullif(current_setting('app.organization_id', true), '')
  AND (
    current_setting('app.realm', true) = 'ORGANIZATION'
    OR (
      current_setting('app.realm', true) = 'CLIENT'
      AND EXISTS (
        SELECT 1 FROM "FactoringRequest" r
        JOIN "Customer" c ON c.id = r."customerId"
        WHERE r.id = "RequestDocument"."requestId"
          AND r."organizationId" = "RequestDocument"."organizationId"
          AND c."userId" = nullif(current_setting('app.user_id', true), '')
      )
    )
  )
);

CREATE POLICY request_document_insert ON "RequestDocument" FOR INSERT WITH CHECK (
  "organizationId" = nullif(current_setting('app.organization_id', true), '')
  AND "uploadedByUserId" = nullif(current_setting('app.user_id', true), '')
  AND (
    (
      current_setting('app.realm', true) = 'ORGANIZATION'
      AND EXISTS (
        SELECT 1 FROM "FactoringRequest" r
        WHERE r.id = "RequestDocument"."requestId"
          AND r."organizationId" = "RequestDocument"."organizationId"
      )
    )
    OR
    (
      current_setting('app.realm', true) = 'CLIENT'
      AND EXISTS (
        SELECT 1 FROM "FactoringRequest" r
        JOIN "Customer" c ON c.id = r."customerId"
        WHERE r.id = "RequestDocument"."requestId"
          AND r."organizationId" = "RequestDocument"."organizationId"
          AND c."userId" = nullif(current_setting('app.user_id', true), '')
      )
    )
  )
);

GRANT SELECT, INSERT ON "RequestDocument" TO infinity_app;

-- Se amplía la lista cerrada de acciones auditables sin relajar actor ni organización.
CREATE OR REPLACE FUNCTION app_write_audit(
  p_organization_id text,
  p_actor_user_id text,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_ip text,
  p_user_agent text,
  p_previous jsonb,
  p_new jsonb
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_realm text;
  v_actor text;
  v_org text;
BEGIN
  IF coalesce(current_setting('app.auth_purpose', true), '') NOT IN (
    'request', 'create_session', 'login_failure', 'password_reset', 'password_reset_consume', 'change_password'
  ) THEN
    RAISE EXCEPTION 'audit purpose missing';
  END IF;
  IF p_action NOT IN (
    'auth.login_succeeded', 'auth.login_failed', 'auth.logout',
    'auth.password_reset_requested', 'auth.password_reset_completed',
    'auth.password_changed', 'auth.session_revoked',
    'user.created', 'user.updated', 'role.permissions_updated',
    'organization.created', 'organization.updated', 'branch.created', 'branch.updated',
    'customer.created', 'customer.updated', 'request.created', 'request.submitted', 'request.updated',
    'request.document.uploaded', 'request.document.downloaded'
  ) THEN
    RAISE EXCEPTION 'invalid audit action';
  END IF;
  v_realm := current_setting('app.realm', true);
  v_actor := nullif(current_setting('app.user_id', true), '');
  v_org := nullif(current_setting('app.organization_id', true), '');
  IF v_realm = 'AUTH' THEN
    IF p_action NOT IN ('auth.login_failed', 'auth.password_reset_requested', 'auth.password_reset_completed') THEN
      RAISE EXCEPTION 'audit action not allowed';
    END IF;
  ELSIF v_realm IN ('PLATFORM', 'ORGANIZATION', 'CLIENT') THEN
    IF p_actor_user_id IS DISTINCT FROM v_actor THEN
      RAISE EXCEPTION 'audit actor mismatch';
    END IF;
    IF v_realm <> 'PLATFORM' AND p_organization_id IS DISTINCT FROM v_org THEN
      RAISE EXCEPTION 'audit organization mismatch';
    END IF;
  ELSE
    RAISE EXCEPTION 'audit realm missing';
  END IF;
  INSERT INTO "AuditLog" (
    id, "organizationId", "actorUserId", action, "entityType", "entityId",
    "ipAddress", "userAgent", "previousValues", "newValues", "createdAt"
  ) VALUES (
    gen_random_uuid()::text, p_organization_id, p_actor_user_id, p_action, p_entity_type, p_entity_id,
    p_ip, p_user_agent, p_previous, p_new, now()
  );
END;
$$;
REVOKE ALL ON FUNCTION app_write_audit(text,text,text,text,text,text,text,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_write_audit(text,text,text,text,text,text,text,jsonb,jsonb) TO infinity_app;
