-- 0002_auth — credentials for app_user + a privileged login lookup.

ALTER TABLE app_user ADD COLUMN password_hash text;

-- Global-unique, case-insensitive email so login-by-email is unambiguous.
CREATE UNIQUE INDEX app_user_email_unique ON app_user (lower(email));

-- Login happens before a tenant is known, so the lookup must cross tenants.
-- A SECURITY DEFINER function bypasses RLS for exactly this one read, so the
-- runtime app role needs no BYPASSRLS. Provisioning (createUser/createTenant)
-- runs via withAdmin on a privileged connection.
CREATE FUNCTION auth_find_user(p_email text)
RETURNS TABLE (id uuid, tenant_id uuid, role text, email text, password_hash text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, tenant_id, role, email, password_hash
  FROM app_user
  WHERE lower(email) = lower(p_email)
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION auth_find_user(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_find_user(text) TO app_authenticated;
