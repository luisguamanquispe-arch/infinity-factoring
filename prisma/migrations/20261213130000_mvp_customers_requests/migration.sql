-- MVP: clientes externos y solicitudes, dentro de la única empresa FLUJO FACTORING S.A.
CREATE TYPE "CustomerType" AS ENUM ('NATURAL_PERSON', 'LEGAL_ENTITY');
CREATE TYPE "RequestStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'OBSERVED', 'RESUBMITTED', 'APPROVED', 'REJECTED');

CREATE TABLE "Customer" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "userId" TEXT,
  "type" "CustomerType" NOT NULL,
  "identification" TEXT NOT NULL,
  "legalName" TEXT,
  "firstName" TEXT,
  "lastName" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "address" TEXT,
  "economicActivity" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Customer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Customer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Customer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Customer_identity_shape_check" CHECK (
    ("type" = 'NATURAL_PERSON' AND "firstName" IS NOT NULL AND "lastName" IS NOT NULL AND "legalName" IS NULL)
    OR ("type" = 'LEGAL_ENTITY' AND "legalName" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "Customer_userId_key" ON "Customer"("userId");
CREATE UNIQUE INDEX "Customer_organizationId_identification_key" ON "Customer"("organizationId", "identification");
CREATE INDEX "Customer_organizationId_type_idx" ON "Customer"("organizationId", "type");
CREATE INDEX "Customer_organizationId_legalName_idx" ON "Customer"("organizationId", "legalName");

CREATE TABLE "FactoringRequest" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "createdByUserId" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "description" TEXT,
  "status" "RequestStatus" NOT NULL DEFAULT 'DRAFT',
  "submittedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FactoringRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FactoringRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "FactoringRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "FactoringRequest_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FactoringRequest_reference_key" ON "FactoringRequest"("reference");
CREATE INDEX "FactoringRequest_organizationId_status_createdAt_idx" ON "FactoringRequest"("organizationId", "status", "createdAt");
CREATE INDEX "FactoringRequest_customerId_createdAt_idx" ON "FactoringRequest"("customerId", "createdAt");

ALTER TABLE "Customer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Customer" FORCE ROW LEVEL SECURITY;
ALTER TABLE "FactoringRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FactoringRequest" FORCE ROW LEVEL SECURITY;

CREATE POLICY customer_select ON "Customer" FOR SELECT USING (
  (current_setting('app.realm', true) = 'ORGANIZATION'
   AND "organizationId" = nullif(current_setting('app.organization_id', true), ''))
  OR
  (current_setting('app.realm', true) = 'CLIENT'
   AND "userId" = nullif(current_setting('app.user_id', true), '')
   AND "organizationId" = nullif(current_setting('app.organization_id', true), ''))
);
CREATE POLICY customer_insert ON "Customer" FOR INSERT WITH CHECK (
  current_setting('app.realm', true) = 'ORGANIZATION'
  AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
);
CREATE POLICY customer_update ON "Customer" FOR UPDATE USING (
  current_setting('app.realm', true) = 'ORGANIZATION'
  AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
) WITH CHECK (
  current_setting('app.realm', true) = 'ORGANIZATION'
  AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
);

CREATE POLICY factoring_request_select ON "FactoringRequest" FOR SELECT USING (
  (current_setting('app.realm', true) = 'ORGANIZATION'
   AND "organizationId" = nullif(current_setting('app.organization_id', true), ''))
  OR
  (current_setting('app.realm', true) = 'CLIENT'
   AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
   AND EXISTS (
     SELECT 1 FROM "Customer" c
     WHERE c.id = "FactoringRequest"."customerId"
       AND c."userId" = nullif(current_setting('app.user_id', true), '')
   ))
);
CREATE POLICY factoring_request_insert ON "FactoringRequest" FOR INSERT WITH CHECK (
  (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
  OR
  (
    current_setting('app.realm', true) = 'CLIENT'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
    AND "createdByUserId" = nullif(current_setting('app.user_id', true), '')
    AND "status" IN ('DRAFT', 'SUBMITTED')
    AND EXISTS (
      SELECT 1 FROM "Customer" c
      WHERE c.id = "FactoringRequest"."customerId"
        AND c."userId" = nullif(current_setting('app.user_id', true), '')
        AND c."organizationId" = "FactoringRequest"."organizationId"
    )
  )
);
CREATE POLICY factoring_request_update ON "FactoringRequest" FOR UPDATE USING (
  current_setting('app.realm', true) = 'ORGANIZATION'
  AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
) WITH CHECK (
  current_setting('app.realm', true) = 'ORGANIZATION'
  AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
);

GRANT SELECT, INSERT, UPDATE ON "Customer" TO infinity_app;
GRANT SELECT, INSERT, UPDATE ON "FactoringRequest" TO infinity_app;

-- Acciones de auditoría específicas del MVP, manteniendo la validación de actor y empresa.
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
    'customer.created', 'customer.updated', 'request.created', 'request.submitted', 'request.updated'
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
