-- Dos aprobaciones favorables e independientes por solicitud.
CREATE TABLE "RequestApproval" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "approverUserId" TEXT NOT NULL,
  "approvalNumber" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RequestApproval_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RequestApproval_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestApproval_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "FactoringRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestApproval_approverUserId_fkey" FOREIGN KEY ("approverUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestApproval_number_check" CHECK ("approvalNumber" IN (1, 2))
);
CREATE UNIQUE INDEX "RequestApproval_request_approver_key" ON "RequestApproval"("requestId", "approverUserId");
CREATE UNIQUE INDEX "RequestApproval_request_number_key" ON "RequestApproval"("requestId", "approvalNumber");
CREATE INDEX "RequestApproval_org_request_created_idx" ON "RequestApproval"("organizationId", "requestId", "createdAt");
CREATE INDEX "RequestApproval_approverUserId_idx" ON "RequestApproval"("approverUserId");

ALTER TABLE "RequestApproval" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RequestApproval" FORCE ROW LEVEL SECURITY;

CREATE POLICY request_approval_select ON "RequestApproval" FOR SELECT USING (
  current_setting('app.realm', true) = 'ORGANIZATION'
  AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
);
CREATE POLICY request_approval_insert ON "RequestApproval" FOR INSERT WITH CHECK (
  current_setting('app.realm', true) = 'ORGANIZATION'
  AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  AND "approverUserId" = nullif(current_setting('app.user_id', true), '')
  AND EXISTS (
    SELECT 1 FROM "FactoringRequest" r
    WHERE r.id = "RequestApproval"."requestId"
      AND r."organizationId" = "RequestApproval"."organizationId"
  )
);
GRANT SELECT, INSERT ON "RequestApproval" TO infinity_app;

-- La única actualización habilitada sobre solicitudes es el paso a APPROVED,
-- y RLS exige que existan dos aprobadores distintos.
CREATE POLICY factoring_request_dual_approval_update ON "FactoringRequest"
FOR UPDATE
USING (
  current_setting('app.realm', true) = 'ORGANIZATION'
  AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  AND "status" <> 'APPROVED'
)
WITH CHECK (
  current_setting('app.realm', true) = 'ORGANIZATION'
  AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  AND "status" = 'APPROVED'
  AND (
    SELECT count(DISTINCT a."approverUserId")
    FROM "RequestApproval" a
    WHERE a."requestId" = "FactoringRequest"."id"
      AND a."organizationId" = "FactoringRequest"."organizationId"
  ) >= 2
);
GRANT UPDATE ("status", "updatedAt") ON "FactoringRequest" TO infinity_app;

-- Incorpora el evento de aprobación a la lista cerrada de auditoría.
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
    'request.document.uploaded', 'request.document.downloaded',
    'request.observation.created', 'request.observation.responded',
    'request.approved'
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
