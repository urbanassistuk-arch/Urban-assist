-- Regression guard for the admin_assign_booking digest bug (see
-- docs/PLAN-admin-assign-digest-2026-10-01.md).
--
-- pgcrypto, pg_trgm and uuid-ossp live in the `extensions` schema on every
-- Supabase stack - local and hosted alike.
-- 202608080008_pin_btree_gist_to_extensions_schema.sql documents the same rule for
-- btree_gist. `create extension if not exists pgcrypto` in 202607210001 is
-- therefore a no-op there: the extension is already present in `extensions`, the
-- IF NOT EXISTS clause matches, and nothing moves.
--
-- A function declared `set search_path = ''` resolves NO function by bare name -
-- only `schema.fn(...)`. So both `digest(v_otp, 'sha256')` and
-- `public.digest(v_otp, 'sha256')` raise
-- `function public.digest(text, unknown) does not exist`. PL/pgSQL defers name
-- resolution to call time, so such a body creates cleanly and only explodes when
-- the branch executes; a `language sql` body would instead be rejected at CREATE.
-- That is exactly how admin_assign_booking shipped a broken OTP path: no fixture
-- booking had an eligible candidate, so no test ever reached the branch.
--
-- This RPC lists functions currently in that trap. It is a detector, not a fix:
-- every hit needs a hand-written migration that schema-qualifies the call.
--
-- Scope note: restricted to `public` and `audit` on purpose. Supabase manages
-- `vault`, `pgbouncer`, `auth`, `storage`, `realtime`, `graphql` and friends; a
-- finding there is not ours to fix and would make this permanently red.
--
-- Rollback: drop function public.list_unqualified_extension_calls();

create or replace function public.list_unqualified_extension_calls()
returns table (
  schema text,
  name text,
  snippet text
)
language sql
stable
security definer
set search_path = ''
as $fn$
  -- Backslash-free on purpose: `\.` and `\s` are avoided so this body can also be
  -- pasted into psql or execute_sql unchanged, with no escaping surprises.
  --   [^a-zA-Z0-9_.]  requires a real identifier boundary, so `extensions.digest(`
  --                   does NOT match (the preceding `.` is excluded).
  --   public[.]       is the second, separate alternative that DOES match the bug.
  with pattern as (
    select '(^|[^a-zA-Z0-9_.])(digest|hmac|crypt|gen_salt|gen_random_bytes|encrypt|decrypt|pgp_sym_encrypt|pgp_sym_decrypt|similarity|word_similarity|uuid_generate_v4)[[:space:]]*\(|public[.](digest|hmac|crypt|gen_salt|gen_random_bytes|encrypt|decrypt|pgp_sym_encrypt|pgp_sym_decrypt|similarity|word_similarity|uuid_generate_v4)[[:space:]]*\(' as re
  ),
  offenders as (
    select n.nspname::text as schema,
           p.proname::text as name,
           p.prosrc::text as prosrc,
           regexp_instr(p.prosrc, (select re from pattern)) as hit
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    cross join pattern
    where n.nspname in ('public', 'audit')
      -- Never report this detector on itself: its own body spells every watched
      -- function name out inside the pattern literal above, so the bare-name
      -- alternative matches its own source.
      and p.proname <> 'list_unqualified_extension_calls'
      -- search_path pinned to the empty string. substr(setting, 13) drops the
      -- `search_path=` prefix (12 chars); nullif() then treats '', "" and ''''
      -- all as "empty", which is how the three spellings normalise.
      and exists (
        select 1
        from unnest(p.proconfig) as s(setting)
        where s.setting like 'search_path=%'
          and nullif(btrim(substr(s.setting, 13), '"'''), '') is null
      )
      and p.prosrc ~ (select re from pattern)
  )
  -- Window the offending line with a little context either side so a CI failure
  -- names the exact call without a second round trip.
  select o.schema,
         o.name,
         replace(substring(o.prosrc from greatest(1, o.hit - 40) for 160), chr(10), ' ')
  from offenders o
  order by o.schema, o.name;
$fn$;

revoke all on function public.list_unqualified_extension_calls() from public, anon, authenticated;
grant execute on function public.list_unqualified_extension_calls() to service_role;

-- ---------------------------------------------------------------------------
-- Self-test. A detector that cannot be shown to fail is indistinguishable from one
-- that cannot fail - and the regex above is the only thing standing between a
-- future migration and a repeat of this bug. Assert the four shapes here, at
-- apply time, so the guarantee holds on every `db reset` in CI and on every
-- future production application rather than only in a test that someone can
-- quietly weaken.
--
-- These are literals, not live functions: no broken function is ever created.
-- ---------------------------------------------------------------------------
do $self_test$
declare
  re constant text :=
    '(^|[^a-zA-Z0-9_.])(digest|hmac|crypt|gen_salt|gen_random_bytes|encrypt|decrypt|pgp_sym_encrypt|pgp_sym_decrypt|similarity|word_similarity|uuid_generate_v4)[[:space:]]*\(|public[.](digest|hmac|crypt|gen_salt|gen_random_bytes|encrypt|decrypt|pgp_sym_encrypt|pgp_sym_decrypt|similarity|word_similarity|uuid_generate_v4)[[:space:]]*\(';
  cases constant text[][] := array[
    -- { source, must_match, why }
    array['return encode(public.digest(v_otp, ''sha256''), ''hex'');', 't',
          'the exact admin_assign_booking bug shape'],
    array['return encode(gen_random_bytes(4)::text, ''hex'');', 't',
          'a bare call with no schema at all'],
    array['return encode(digest(v_otp, ''sha256''), ''hex'');', 't',
          'a bare call to a watched function'],
    array['return encode(extensions.digest(v_otp, ''sha256''), ''hex'');', 'f',
          'correctly qualified - the shape the fix produced'],
    array['return extensions.digest(v_otp, ''sha256'');', 'f',
          'correctly qualified, statement result'],
    array['return encode(gen_random_uuid()::text, ''hex'');', 'f',
          'gen_random_uuid is in pg_catalog, not an extension schema']
  ];
  c text[];
  got boolean;
begin
  foreach c slice 1 in array cases loop
    got := c[1] ~ re;
    if got <> (c[2] = 't') then
      raise exception
        'list_unqualified_extension_calls self-test failed for % - expected match=%, got %',
        c[3], c[2], got;
    end if;
  end loop;
end
$self_test$;