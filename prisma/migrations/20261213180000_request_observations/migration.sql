-- Historial inmutable de observaciones internas y respuestas del cliente.
CREATE TABLE "RequestObservation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "authorUserId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RequestObservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RequestObservation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestObservation_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "FactoringRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestObservation_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestObservation_body_check" CHECK (length(trim("body")) BETWEEN 1 AND 4000)
);
CREATE INDEX "RequestObservation_org_request_created_idx" ON "RequestObservation"("organizationId", "requestId", "createdAt");
CREATE INDEX "RequestObservation_authorUserId_idx" ON "RequestObservation"("authorUserId");

CREATE TABLE "RequestObservationResponse" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "observationId" TEXT NOT NULL,
  "authorUserId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RequestObservationResponse_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RequestObservationResponse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestObservationResponse_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "RequestObservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestObservationResponse_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RequestObservationResponse_body_check" CHECK (length(trim("body")) BETWEEN 1 AND 4000)
);
CREATE INDEX "RequestObservationResponse_org_observation_created_idx" ON "RequestObservationResponse"("organizationId", "observationId", "createdAt");
CREATE INDEX "RequestObservationResponse_authorUserId_idx" ON "RequestObservationResponse"("authorUserId");

ALTER TABLE "RequestObservation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RequestObservation" FORCE ROW LEVEL SECURITY;
ALTER TABLE "RequestObservationResponse" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RequestObservationResponse" FORCE ROW LEVEL SECURITY;

CREATE POLICY request_observation_select ON "RequestObservation" FOR SELECT USING (
  "organizationId" = nullif(current_setting('app.organization_id', true), '')
  AND (
    current_setting('app.realm', true) = 'ORGANIZATION'
    OR (
      current_setting('app.realm', true) = 'CLIENT'
      AND EXISTS (
        SELECT 1 FROM "FactoringRequest" r
        JOIN "Customer" c ON c.id = r."customerId"
        WHERE r.id = "RequestObservation"."requestId"
          AND r."organizationId" = "RequestObservation"."organizationId"
          AND c."userId" = nullif(current_setting('app.user_id', true), '')
      )
    )
  )
);
CREATE POLICY request_observation_insert ON "RequestObservation" FOR INSERT WITH CHECK (
  "organizationId" = nullif(current_setting('app.organization_id', true), '')
  AND "authorUserId" = nullif(current_setting('app.user_id', true), '')
  AND current_setting('app.realm', true) = 'ORGANIZATION'
  AND EXISTS (
    SELECT 1 FROM "FactoringRequest" r
    WHERE r.id = "RequestObservation"."requestId"
      AND r."organizationId" = "RequestObservation"."organizationId"
  )
);

CREATE POLICY observation_response_select ON "RequestObservationResponse" FOR SELECT USING (
  "organizationId" = nullif(current_setting('app.organization_id', true), '')
  AND (
    current_setting('app.realm', true) = 'ORGANIZATION'
    OR (
      current_setting('app.realm', true) = 'CLIENT'
      AND EXISTS (
        SELECT 1 FROM "RequestObservation" o
        JOIN "FactoringRequest" r ON r.id = o."requestId"
        JOIN "Customer" c ON c.id = r."customerId"
        WHERE o.id = "RequestObservationResponse"."observationId"
          AND o."organizationId" = "RequestObservationResponse"."organizationId"
          AND r."organizationId" = "RequestObservationResponse"."organizationId"
          AND c."userId" = nullif(current_setting('app.user_id', true), '')
      )
    )
  )
);
CREATE POLICY observation_response_insert ON "RequestObservationResponse" FOR INSERT WITH CHECK (
  "organizationId" = nullif(current_setting('app.organization_id', true), '')
  AND "authorUserId" = nullif(current_setting('app.user_id', true), '')
  AND current_setting('app.realm', true) = 'CLIENT'
  AND EXISTS (
    SELECT 1 FROM "RequestObservation" o
    JOIN "FactoringRequest" r ON r.id = o."requestId"
    JOIN "Customer" c ON c.id = r."customerId"
    WHERE o.id = "RequestObservationResponse"."observationId"
      AND o."organizationId" = "RequestObservationResponse"."organizationId"
      AND r."organizationId" = "RequestObservationResponse"."organizationId"
      AND c."userId" = nullif(current_setting('app.user_id', true), '')
  )
);

GRANT SELECT, INSERT ON "RequestObservation" TO infinity_app;
GRANT SELECT, INSERT ON "RequestObservationResponse" TO infinity_app;

-- Amplía únicamente la lista cerrada de eventos auditables.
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
    'request.observation.created', 'request.observation.responded'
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
