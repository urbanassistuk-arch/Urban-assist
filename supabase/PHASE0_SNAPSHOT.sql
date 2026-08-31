-- Phase 0 — snapshot (read-only, run first, save the output)
-- Run against the live project (xouanfmyieodnqmmkuxi) before applying 20260831060000
-- Save output as supabase/.snapshots/phase0_before.csv or similar for diff in Phase 4

-- 0a. function privileges before
select p.proname, p.pronargs,
       has_function_privilege('anon', p.oid,'EXECUTE') as anon_x,
       has_function_privilege('authenticated', p.oid,'EXECUTE') as auth_x,
       p.prosecdef as security_definer,
       pg_get_function_identity_arguments(p.oid) as args
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' order by 1,2;

-- 0b. table privileges before
select c.relname, c.relrowsecurity,
       has_table_privilege('anon',c.oid,'SELECT') as anon_sel,
       has_table_privilege('anon',c.oid,'INSERT') as anon_ins,
       has_table_privilege('anon',c.oid,'UPDATE') as anon_upd,
       has_table_privilege('anon',c.oid,'DELETE') as anon_del
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' order by 1;

-- 0c. default ACL before
select * from pg_default_acl where defaclobjtype in ('f','r');

-- 0d. advisory check: count SECURITY DEFINER anon-executable
select count(*) as secdef_anon_executable
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prosecdef and has_function_privilege('anon', p.oid,'EXECUTE');
