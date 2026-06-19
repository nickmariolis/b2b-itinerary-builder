-- 0001_init — multi-tenant schema with row-level security.
-- RLS is mandatory from M0 (PLAN.md auto-decision #1): tenant isolation is
-- enforced in the database, not just the app layer. The app connects, SET ROLE
-- app_authenticated (a non-superuser, so RLS applies even with FORCE), and sets
-- app.tenant_id per transaction. Money is integer minor units (#2). Public
-- proposal tokens are stored hashed with mandatory expiry (#4).

-- Non-login app role. RLS is bypassed for superusers, so the app MUST run as this.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_authenticated') THEN
    CREATE ROLE app_authenticated NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO app_authenticated;

-- ── tables ──────────────────────────────────────────────────────────────────

CREATE TABLE tenant (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL,
  default_currency text NOT NULL DEFAULT 'EUR',
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app_user (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  email      text NOT NULL,
  role       text NOT NULL CHECK (role IN ('admin', 'agent')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email)
);

CREATE TABLE itinerary (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  title      text NOT NULL,
  status     text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'proposed', 'confirmed')),
  currency   text NOT NULL,
  party      jsonb NOT NULL DEFAULT '{}'::jsonb,
  date_from  date,
  date_to    date,
  version    integer NOT NULL DEFAULT 1,   -- optimistic concurrency (#9)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX itinerary_tenant_idx ON itinerary (tenant_id, updated_at DESC);

CREATE TABLE itinerary_item (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id      uuid NOT NULL REFERENCES itinerary(id) ON DELETE CASCADE,
  tenant_id         uuid NOT NULL,
  day_index         integer NOT NULL,
  type              text NOT NULL CHECK (type IN ('transport', 'accommodation', 'activity')),
  title             text NOT NULL,
  subtitle          text,
  net_cost_amount   bigint NOT NULL,        -- integer minor units (#2)
  net_cost_currency text NOT NULL,
  price_lock_amount bigint,                 -- manual override (#D4); itinerary currency
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX itinerary_item_itinerary_idx ON itinerary_item (itinerary_id);
CREATE INDEX itinerary_item_tenant_idx ON itinerary_item (tenant_id);

CREATE TABLE proposal (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  itinerary_id      uuid NOT NULL REFERENCES itinerary(id) ON DELETE CASCADE,
  version           integer NOT NULL DEFAULT 1,
  public_token_hash text NOT NULL UNIQUE,   -- store the hash, never the token (#4)
  expires_at        timestamptz NOT NULL,   -- mandatory expiry (#4)
  revoked           boolean NOT NULL DEFAULT false,
  payload           jsonb NOT NULL,         -- the ClientProposal DTO (sell only — leak-free)
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX proposal_tenant_idx ON proposal (tenant_id);

-- ── row-level security ──────────────────────────────────────────────────────
-- FORCE so the table owner is subject too; superusers still bypass, hence the
-- app uses the non-superuser app_authenticated role. No tenant context => the
-- predicate is NULL => zero rows (fail closed).

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['app_user', 'itinerary', 'itinerary_item', 'proposal'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting(''app.tenant_id'', true)::uuid) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true)::uuid)',
      t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO app_authenticated', t);
  END LOOP;
END $$;

-- tenant table: a tenant may read only its own row; provisioning is an admin op.
ALTER TABLE tenant ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_self ON tenant
  USING (id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (id = current_setting('app.tenant_id', true)::uuid);
GRANT SELECT ON tenant TO app_authenticated;

-- ── public proposal access (no auth, no tenant context) ─────────────────────
-- SECURITY DEFINER runs as the (superuser) owner, bypassing RLS, and exposes
-- ONLY the leak-free payload for a live, non-revoked token. Generic null result
-- for missing/expired/revoked => no oracle.

CREATE FUNCTION get_public_proposal(p_token_hash text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT payload
  FROM proposal
  WHERE public_token_hash = p_token_hash
    AND revoked = false
    AND expires_at > now()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION get_public_proposal(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_public_proposal(text) TO app_authenticated;
