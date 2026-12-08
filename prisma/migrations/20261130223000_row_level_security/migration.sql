-- Segunda barrera de aislamiento. La aplicación usa el rol infinity_app.
-- El rol de migración es superusuario y solo lo usa Prisma Migrate.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'infinity_app') THEN
    RAISE EXCEPTION 'Falta el rol infinity_app. Use el contenedor Docker de este proyecto.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'infinity_app' AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'infinity_app no puede ser superusuario ni omitir RLS.';
  END IF;
END $$;

ALTER TABLE "Role" ADD CONSTRAINT "Role_scope_matches" CHECK (
  ("organizationId" IS NULL AND "scopeKey" = 'PLATFORM')
  OR ("organizationId" IS NOT NULL AND "scopeKey" = "organizationId")
);

CREATE FUNCTION audit_log_immutable() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only';
END;
$$;

CREATE TRIGGER audit_log_no_update
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();

CREATE FUNCTION app_require_purpose(p_expected text) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('app.auth_purpose', true) IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'purpose mismatch';
  END IF;
END;
$$;

CREATE FUNCTION app_find_user_for_login(p_email text)
RETURNS TABLE (
  "id" text,
  "email" text,
  "passwordHash" text,
  "fullName" text,
  "realm" text,
  "status" text,
  "organizationId" text,
  "organizationStatus" text,
  "failedLoginCount" integer,
  "lockedUntil" timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, u.email, u."passwordHash", u."fullName", u.realm::text, u.status::text,
         u."organizationId", o.status::text, u."failedLoginCount", u."lockedUntil"
  FROM "User" u
  LEFT JOIN "Organization" o ON o.id = u."organizationId"
  WHERE u.email = lower(btrim(p_email));
$$;

CREATE FUNCTION app_register_login_failure(p_user_id text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM app_require_purpose('login_failure');
  UPDATE "User"
  SET "failedLoginCount" = "failedLoginCount" + 1,
      "lockedUntil" = CASE
        WHEN "failedLoginCount" + 1 >= 5 THEN now() + interval '15 minutes'
        ELSE "lockedUntil"
      END
  WHERE id = p_user_id;
END;
$$;

CREATE FUNCTION app_register_login_success(p_user_id text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM app_require_purpose('create_session');
  IF p_user_id IS DISTINCT FROM nullif(current_setting('app.user_id', true), '') THEN
    RAISE EXCEPTION 'login user mismatch';
  END IF;
  UPDATE "User"
  SET "failedLoginCount" = 0, "lockedUntil" = NULL
  WHERE id = p_user_id;
END;
$$;

CREATE FUNCTION app_create_session(
  p_session_id text,
  p_user_id text,
  p_token_hash text,
  p_expires_at timestamptz,
  p_idle_expires_at timestamptz,
  p_ip text,
  p_user_agent text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM app_require_purpose('create_session');
  IF p_user_id IS DISTINCT FROM nullif(current_setting('app.user_id', true), '') THEN
    RAISE EXCEPTION 'session user mismatch';
  END IF;
  IF current_setting('app.realm', true) IS DISTINCT FROM (SELECT realm::text FROM "User" WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'session realm mismatch';
  END IF;
  IF (SELECT "organizationId" FROM "User" WHERE id = p_user_id)
     IS DISTINCT FROM nullif(current_setting('app.organization_id', true), '') THEN
    RAISE EXCEPTION 'session organization mismatch';
  END IF;
  INSERT INTO "Session" (
    id, "userId", "tokenHash", "expiresAt", "idleExpiresAt", "ipAddress", "userAgent", "createdAt", "lastSeenAt"
  ) VALUES (
    p_session_id, p_user_id, p_token_hash, p_expires_at, p_idle_expires_at, p_ip, p_user_agent, now(), now()
  );
END;
$$;

CREATE FUNCTION app_resolve_session(p_token_hash text, p_idle_seconds integer)
RETURNS TABLE (
  "sessionId" text,
  "userId" text,
  "email" text,
  "fullName" text,
  "realm" text,
  "organizationId" text,
  "organizationName" text,
  "branchId" text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id text;
  v_user_id text;
  v_expires timestamptz;
BEGIN
  SELECT s.id, s."userId", s."expiresAt"
    INTO v_id, v_user_id, v_expires
  FROM "Session" s
  JOIN "User" u ON u.id = s."userId"
  LEFT JOIN "Organization" o ON o.id = u."organizationId"
  WHERE s."tokenHash" = p_token_hash
    AND s."revokedAt" IS NULL
    AND s."expiresAt" > now()
    AND s."idleExpiresAt" > now()
    AND u.status = 'ACTIVE'
    AND (u."organizationId" IS NULL OR o.status = 'ACTIVE');

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE "Session"
  SET "lastSeenAt" = now(),
      "idleExpiresAt" = LEAST(v_expires, now() + make_interval(secs => p_idle_seconds))
  WHERE id = v_id;

  RETURN QUERY
  SELECT s.id, u.id, u.email, u."fullName", u.realm::text, u."organizationId", o."legalName", u."branchId"
  FROM "Session" s
  JOIN "User" u ON u.id = s."userId"
  LEFT JOIN "Organization" o ON o.id = u."organizationId"
  WHERE s.id = v_id;
END;
$$;

CREATE FUNCTION app_revoke_session(p_session_id text, p_actor text) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  PERFORM app_require_purpose('request');
  IF p_actor IS DISTINCT FROM nullif(current_setting('app.user_id', true), '') THEN
    RAISE EXCEPTION 'actor mismatch';
  END IF;
  UPDATE "Session" s
  SET "revokedAt" = now(), "revokedByUserId" = p_actor
  WHERE s.id = p_session_id
    AND s."revokedAt" IS NULL
    AND (
      s."userId" = p_actor
      OR current_setting('app.realm', true) = 'PLATFORM'
      OR (
        current_setting('app.realm', true) = 'ORGANIZATION'
        AND current_setting('app.session_scope', true) = 'organization'
        AND EXISTS (
          SELECT 1
          FROM "User" target
          JOIN "User" actor ON actor.id = p_actor
          WHERE target.id = s."userId"
            AND target."organizationId" = actor."organizationId"
            AND target.realm <> 'PLATFORM'
        )
      )
    );
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count > 0;
END;
$$;

CREATE FUNCTION app_change_own_password(p_user_id text, p_password_hash text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM app_require_purpose('change_password');
  IF p_user_id IS DISTINCT FROM nullif(current_setting('app.user_id', true), '') THEN
    RAISE EXCEPTION 'password actor mismatch';
  END IF;
  UPDATE "User"
  SET "passwordHash" = p_password_hash, "passwordChangedAt" = now(), "failedLoginCount" = 0, "lockedUntil" = NULL
  WHERE id = p_user_id;
  UPDATE "Session"
  SET "revokedAt" = now(), "revokedByUserId" = p_user_id
  WHERE "userId" = p_user_id AND "revokedAt" IS NULL;
END;
$$;

CREATE FUNCTION app_create_password_reset(
  p_token_id text,
  p_user_id text,
  p_token_hash text,
  p_expires_at timestamptz,
  p_ip text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recent integer;
BEGIN
  PERFORM app_require_purpose('password_reset');
  IF p_user_id IS DISTINCT FROM nullif(current_setting('app.user_id', true), '') THEN
    RAISE EXCEPTION 'reset user mismatch';
  END IF;
  SELECT count(*) INTO v_recent
  FROM "PasswordResetToken"
  WHERE "userId" = p_user_id AND "createdAt" > now() - interval '1 hour';
  IF v_recent >= 3 THEN
    RETURN false;
  END IF;
  UPDATE "PasswordResetToken"
  SET "usedAt" = now()
  WHERE "userId" = p_user_id AND "usedAt" IS NULL;
  INSERT INTO "PasswordResetToken" (id, "userId", "tokenHash", "expiresAt", "requestIp", "createdAt")
  VALUES (p_token_id, p_user_id, p_token_hash, p_expires_at, p_ip, now());
  RETURN true;
END;
$$;

CREATE FUNCTION app_consume_password_reset(p_token_hash text, p_password_hash text) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id text;
BEGIN
  PERFORM app_require_purpose('password_reset_consume');
  SELECT "userId" INTO v_user_id
  FROM "PasswordResetToken"
  WHERE "tokenHash" = p_token_hash AND "usedAt" IS NULL AND "expiresAt" > now();
  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;
  UPDATE "PasswordResetToken" SET "usedAt" = now() WHERE "tokenHash" = p_token_hash;
  UPDATE "User"
  SET "passwordHash" = p_password_hash, "passwordChangedAt" = now(), "failedLoginCount" = 0, "lockedUntil" = NULL
  WHERE id = v_user_id;
  UPDATE "Session" SET "revokedAt" = now() WHERE "userId" = v_user_id AND "revokedAt" IS NULL;
  RETURN v_user_id;
END;
$$;

CREATE FUNCTION app_admin_update_user(
  p_target text,
  p_status "UserStatus",
  p_branch_id text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_realm text;
  v_org text;
  v_actor_realm text;
  v_actor_org text;
BEGIN
  PERFORM app_require_purpose('request');
  v_actor_realm := current_setting('app.realm', true);
  v_actor_org := nullif(current_setting('app.organization_id', true), '');
  IF v_actor_realm NOT IN ('PLATFORM', 'ORGANIZATION') THEN
    RAISE EXCEPTION 'user update forbidden';
  END IF;
  SELECT realm::text, "organizationId" INTO v_realm, v_org FROM "User" WHERE id = p_target;
  IF v_realm IS NULL THEN
    RAISE EXCEPTION 'user not found';
  END IF;
  IF v_actor_realm = 'ORGANIZATION' AND (v_org IS DISTINCT FROM v_actor_org OR v_realm = 'PLATFORM') THEN
    RAISE EXCEPTION 'user update forbidden';
  END IF;
  IF p_branch_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "Branch" b WHERE b.id = p_branch_id AND b."organizationId" = v_org
  ) THEN
    RAISE EXCEPTION 'branch mismatch';
  END IF;
  IF p_status <> 'ACTIVE' AND v_realm = 'PLATFORM' AND EXISTS (
    SELECT 1 FROM "UserRole" ur
    JOIN "Role" r ON r.id = ur."roleId"
    WHERE ur."userId" = p_target AND r.code = 'SUPER_ADMIN' AND r."scopeKey" = 'PLATFORM'
  ) AND (
    SELECT count(*) FROM "User" u
    JOIN "UserRole" ur ON ur."userId" = u.id
    JOIN "Role" r ON r.id = ur."roleId"
    WHERE u.realm = 'PLATFORM' AND u.status = 'ACTIVE' AND u.id <> p_target
      AND r.code = 'SUPER_ADMIN' AND r."scopeKey" = 'PLATFORM'
  ) = 0 THEN
    RAISE EXCEPTION 'last super admin';
  END IF;
  UPDATE "User"
  SET status = p_status, "branchId" = p_branch_id, "updatedAt" = now()
  WHERE id = p_target;
END;
$$;

CREATE FUNCTION app_write_audit(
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
    'auth.login_succeeded',
    'auth.login_failed',
    'auth.logout',
    'auth.password_reset_requested',
    'auth.password_reset_completed',
    'auth.password_changed',
    'auth.session_revoked',
    'user.created',
    'user.updated',
    'role.permissions_updated',
    'organization.created',
    'organization.updated',
    'branch.created',
    'branch.updated'
  ) THEN
    RAISE EXCEPTION 'invalid audit action';
  END IF;
  v_realm := current_setting('app.realm', true);
  v_actor := nullif(current_setting('app.user_id', true), '');
  v_org := nullif(current_setting('app.organization_id', true), '');
  IF v_realm = 'AUTH' THEN
    IF p_action NOT IN (
      'auth.login_failed',
      'auth.password_reset_requested',
      'auth.password_reset_completed'
    ) THEN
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

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname LIKE 'app_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO infinity_app', r.sig);
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION audit_log_immutable() FROM PUBLIC;

ALTER TABLE "Organization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Organization" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Branch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Branch" FORCE ROW LEVEL SECURITY;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Role" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Role" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Permission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Permission" FORCE ROW LEVEL SECURITY;
ALTER TABLE "UserRole" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UserRole" FORCE ROW LEVEL SECURITY;
ALTER TABLE "RolePermission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RolePermission" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Session" FORCE ROW LEVEL SECURITY;
ALTER TABLE "PasswordResetToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PasswordResetToken" FORCE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" FORCE ROW LEVEL SECURITY;
ALTER TABLE "FinancialParameter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FinancialParameter" FORCE ROW LEVEL SECURITY;
ALTER TABLE "FinancialParameterVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FinancialParameterVersion" FORCE ROW LEVEL SECURITY;

CREATE POLICY organization_select ON "Organization"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR id = nullif(current_setting('app.organization_id', true), '')
);
CREATE POLICY organization_insert ON "Organization"
FOR INSERT WITH CHECK (current_setting('app.realm', true) = 'PLATFORM');
CREATE POLICY organization_update ON "Organization"
FOR UPDATE USING (current_setting('app.realm', true) = 'PLATFORM')
WITH CHECK (current_setting('app.realm', true) = 'PLATFORM');

CREATE POLICY branch_select ON "Branch"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
);
CREATE POLICY branch_insert ON "Branch"
FOR INSERT WITH CHECK (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
);
CREATE POLICY branch_update ON "Branch"
FOR UPDATE USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
) WITH CHECK (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
);

CREATE POLICY user_select ON "User"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
    AND realm IN ('ORGANIZATION', 'CLIENT')
  )
  OR (
    current_setting('app.realm', true) = 'CLIENT'
    AND id = nullif(current_setting('app.user_id', true), '')
  )
);
CREATE POLICY user_insert ON "User"
FOR INSERT WITH CHECK (
  (
    current_setting('app.realm', true) = 'PLATFORM'
    AND (
      (realm = 'PLATFORM' AND "organizationId" IS NULL)
      OR (realm IN ('ORGANIZATION', 'CLIENT') AND "organizationId" IS NOT NULL)
    )
  )
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
    AND realm IN ('ORGANIZATION', 'CLIENT')
  )
);
CREATE POLICY user_update ON "User"
FOR UPDATE USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
    AND realm IN ('ORGANIZATION', 'CLIENT')
  )
  OR (
    current_setting('app.realm', true) = 'CLIENT'
    AND id = nullif(current_setting('app.user_id', true), '')
  )
) WITH CHECK (
  (
    current_setting('app.realm', true) = 'PLATFORM'
    AND (
      (realm = 'PLATFORM' AND "organizationId" IS NULL)
      OR (realm IN ('ORGANIZATION', 'CLIENT') AND "organizationId" IS NOT NULL)
    )
  )
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
    AND realm IN ('ORGANIZATION', 'CLIENT')
  )
  OR (
    current_setting('app.realm', true) = 'CLIENT'
    AND id = nullif(current_setting('app.user_id', true), '')
    AND realm = 'CLIENT'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
);

CREATE POLICY role_select ON "Role"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
  OR (
    current_setting('app.realm', true) = 'CLIENT'
    AND EXISTS (
      SELECT 1 FROM "UserRole" ur
      WHERE ur."roleId" = "Role".id
        AND ur."userId" = nullif(current_setting('app.user_id', true), '')
    )
  )
);
CREATE POLICY role_insert ON "Role"
FOR INSERT WITH CHECK (
  (
    current_setting('app.realm', true) = 'PLATFORM'
    AND (
      ("organizationId" IS NULL AND "scopeKey" = 'PLATFORM')
      OR ("organizationId" IS NOT NULL AND "scopeKey" = "organizationId")
    )
  )
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
    AND "scopeKey" = "organizationId"
  )
);

CREATE POLICY permission_select ON "Permission"
FOR SELECT USING (
  current_setting('app.realm', true) IN ('PLATFORM', 'ORGANIZATION', 'CLIENT')
);

CREATE POLICY user_role_select ON "UserRole"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR "userId" = nullif(current_setting('app.user_id', true), '')
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "UserRole"."userId"
        AND u."organizationId" = nullif(current_setting('app.organization_id', true), '')
    )
  )
);
CREATE POLICY user_role_insert ON "UserRole"
FOR INSERT WITH CHECK (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "userId"
        AND u."organizationId" = nullif(current_setting('app.organization_id', true), '')
    )
    AND EXISTS (
      SELECT 1 FROM "Role" r
      WHERE r.id = "roleId"
        AND r."organizationId" = nullif(current_setting('app.organization_id', true), '')
    )
  )
);
CREATE POLICY user_role_delete ON "UserRole"
FOR DELETE USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "UserRole"."userId"
        AND u."organizationId" = nullif(current_setting('app.organization_id', true), '')
    )
  )
);

CREATE POLICY role_permission_select ON "RolePermission"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND EXISTS (
      SELECT 1 FROM "Role" r
      WHERE r.id = "RolePermission"."roleId"
        AND r."organizationId" = nullif(current_setting('app.organization_id', true), '')
    )
  )
  OR (
    current_setting('app.realm', true) = 'CLIENT'
    AND EXISTS (
      SELECT 1 FROM "UserRole" ur
      WHERE ur."roleId" = "RolePermission"."roleId"
        AND ur."userId" = nullif(current_setting('app.user_id', true), '')
    )
  )
);
CREATE POLICY role_permission_write ON "RolePermission"
FOR INSERT WITH CHECK (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND EXISTS (
      SELECT 1 FROM "Role" r
      WHERE r.id = "roleId"
        AND r."organizationId" = nullif(current_setting('app.organization_id', true), '')
    )
  )
);
CREATE POLICY role_permission_delete ON "RolePermission"
FOR DELETE USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND EXISTS (
      SELECT 1 FROM "Role" r
      WHERE r.id = "RolePermission"."roleId"
        AND r."organizationId" = nullif(current_setting('app.organization_id', true), '')
    )
  )
);

CREATE POLICY session_select ON "Session"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR "userId" = nullif(current_setting('app.user_id', true), '')
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND current_setting('app.session_scope', true) = 'organization'
    AND EXISTS (
      SELECT 1 FROM "User" u
      WHERE u.id = "Session"."userId"
        AND u."organizationId" = nullif(current_setting('app.organization_id', true), '')
        AND u.realm IN ('ORGANIZATION', 'CLIENT')
    )
  )
);

CREATE POLICY audit_select ON "AuditLog"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
  OR (
    current_setting('app.realm', true) = 'CLIENT'
    AND "actorUserId" = nullif(current_setting('app.user_id', true), '')
  )
);

CREATE POLICY financial_parameter_select ON "FinancialParameter"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
);
CREATE POLICY financial_version_select ON "FinancialParameterVersion"
FOR SELECT USING (
  current_setting('app.realm', true) = 'PLATFORM'
  OR (
    current_setting('app.realm', true) = 'ORGANIZATION'
    AND "organizationId" = nullif(current_setting('app.organization_id', true), '')
  )
);

GRANT SELECT, INSERT, UPDATE ON "Organization" TO infinity_app;
GRANT SELECT, INSERT, UPDATE ON "Branch" TO infinity_app;
GRANT SELECT, INSERT ON "User" TO infinity_app;
GRANT UPDATE ("fullName", "updatedAt") ON "User" TO infinity_app;
GRANT SELECT, INSERT ON "Role" TO infinity_app;
GRANT SELECT ON "Permission" TO infinity_app;
GRANT SELECT, INSERT, DELETE ON "UserRole" TO infinity_app;
GRANT SELECT, INSERT, DELETE ON "RolePermission" TO infinity_app;
GRANT SELECT ON "Session" TO infinity_app;
GRANT SELECT ON "AuditLog" TO infinity_app;
GRANT SELECT ON "FinancialParameter" TO infinity_app;
GRANT SELECT ON "FinancialParameterVersion" TO infinity_app;

ALTER DEFAULT PRIVILEGES FOR ROLE infinity_migrator IN SCHEMA public
  GRANT SELECT ON TABLES TO infinity_app;
