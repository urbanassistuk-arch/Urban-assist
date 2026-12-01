-- Extend list_unqualified_extension_calls() to watch PostGIS calls.
--
-- 20261001170000 moved postgis from `public` to `extensions`, which puts every
-- `public.st_*(` or bare `st_*(` call inside a search_path='' function into the
-- same trap public.digest( was in: it creates cleanly and raises at call time.
-- Same detector, same self-test discipline, one more alternative in the pattern
-- (`st_[a-z0-9_]+`) and three more literal cases. Body otherwise identical to
-- 20261001160000; see that file for the design notes.
--
-- Rollback: re-run 20261001160000.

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
  with pattern as (
    select '(^|[^a-zA-Z0-9_.])(digest|hmac|crypt|gen_salt|gen_random_bytes|encrypt|decrypt|pgp_sym_encrypt|pgp_sym_decrypt|similarity|word_similarity|uuid_generate_v4|st_[a-z0-9_]+)[[:space:]]*\(|public[.](digest|hmac|crypt|gen_salt|gen_random_bytes|encrypt|decrypt|pgp_sym_encrypt|pgp_sym_decrypt|similarity|word_similarity|uuid_generate_v4|st_[a-z0-9_]+)[[:space:]]*\(' as re
  ),
  -- `--` line comments are stripped before matching: a comment that mentions a
  -- call by name (get_assignment_candidates has one) is not a call.
  offenders as (
    select n.nspname::text as schema,
           p.proname::text as name,
           s.src as prosrc,
           regexp_instr(s.src, (select re from pattern)) as hit
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    cross join pattern
    cross join lateral (select regexp_replace(p.prosrc::text, '--[^\n]*', '', 'g') as src) s
    where n.nspname in ('public', 'audit')
      and p.proname <> 'list_unqualified_extension_calls'
      and exists (
        select 1
        from unnest(p.proconfig) as s(setting)
        where s.setting like 'search_path=%'
          and nullif(btrim(substr(s.setting, 13), '"'''), '') is null
      )
      and s.src ~ (select re from pattern)
  )
  select o.schema,
         o.name,
         replace(substring(o.prosrc from greatest(1, o.hit - 40) for 160), chr(10), ' ')
  from offenders o
  order by o.schema, o.name;
$fn$;

revoke all on function public.list_unqualified_extension_calls() from public, anon, authenticated;
grant execute on function public.list_unqualified_extension_calls() to service_role;

do $self_test$
declare
  re constant text :=
    '(^|[^a-zA-Z0-9_.])(digest|hmac|crypt|gen_salt|gen_random_bytes|encrypt|decrypt|pgp_sym_encrypt|pgp_sym_decrypt|similarity|word_similarity|uuid_generate_v4|st_[a-z0-9_]+)[[:space:]]*\(|public[.](digest|hmac|crypt|gen_salt|gen_random_bytes|encrypt|decrypt|pgp_sym_encrypt|pgp_sym_decrypt|similarity|word_similarity|uuid_generate_v4|st_[a-z0-9_]+)[[:space:]]*\(';
  cases constant text[][] := array[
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
          'gen_random_uuid is in pg_catalog, not an extension schema'],
    array['public.st_distancesphere( public.st_makepoint(pl.lng, pl.lat),', 't',
          'the pre-relocation get_assignment_candidates shape'],
    array['select st_makepoint(pl.lng, pl.lat);', 't',
          'a bare PostGIS call'],
    array['extensions.st_distancesphere( extensions.st_makepoint(pl.lng, pl.lat),', 'f',
          'PostGIS correctly qualified after 20261001170000'],
    array['select first_name(p), last_seen_at from t;', 'f',
          'st_ inside another identifier is not a PostGIS call'],
    array['-- null when either side has no coordinates; st_makepoint(null, ...) propagates.', 'f',
          'a SQL line comment naming a call is not a call'],
    array['x := 1; -- st_x( is a comment' || chr(10) || 'select st_y(g);', 't',
          'comment stripping stops at the end of the line']
  ];
  c text[];
  got boolean;
begin
  foreach c slice 1 in array cases loop
    got := regexp_replace(c[1], '--[^\n]*', '', 'g') ~ re;
    if got <> (c[2] = 't') then
      raise exception
        'list_unqualified_extension_calls self-test failed for % - expected match=%, got %',
        c[3], c[2], got;
    end if;
  end loop;
end
$self_test$;
