DROP POLICY session_select ON "Session";

CREATE POLICY session_select ON "Session"
FOR SELECT USING (
  "userId" = nullif(current_setting('app.user_id', true), '')
  OR (
    current_setting('app.realm', true) = 'PLATFORM'
    AND current_setting('app.session_scope', true) = 'platform'
  )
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

CREATE OR REPLACE FUNCTION app_revoke_session(p_session_id text, p_actor text) RETURNS boolean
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
      OR (
        current_setting('app.realm', true) = 'PLATFORM'
        AND current_setting('app.session_scope', true) = 'platform'
      )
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
