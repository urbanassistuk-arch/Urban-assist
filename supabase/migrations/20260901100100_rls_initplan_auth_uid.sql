-- Issue #96: advisor lint auth_rls_initplan, 35 occurrences across 22 tables.
--
-- A bare auth.uid() in a policy expression is re-evaluated per ROW; wrapped as
-- (select auth.uid()) it becomes an InitPlan and runs once per query. Pure
-- rewrite, no behaviour change — the expression value is identical.
--
-- Generated from pg_policies rather than hand-editing 35 policies: hand edits
-- drift (three definitions of get_assignment_candidates taught us that), and
-- ALTER POLICY only touches the expressions, never roles/cmd/permissive.
--
-- pg_policies renders an already-wrapped call as "( SELECT auth.uid() AS uid)",
-- so the filter excludes those to keep this idempotent — a second run finds
-- nothing to do.

do $$
declare
  r record;
  v_using text;
  v_check text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') like '%auth.uid()%'
        or coalesce(with_check, '') like '%auth.uid()%')
      and coalesce(qual, '') not like '%SELECT auth.uid()%'
      and coalesce(with_check, '') not like '%SELECT auth.uid()%'
  loop
    v_using := case when r.qual is not null
      then format(' using (%s)', replace(r.qual, 'auth.uid()', '(select auth.uid())'))
      else '' end;
    v_check := case when r.with_check is not null
      then format(' with check (%s)', replace(r.with_check, 'auth.uid()', '(select auth.uid())'))
      else '' end;
    execute format('alter policy %I on %I.%I%s%s',
      r.policyname, r.schemaname, r.tablename, v_using, v_check);
    raise notice 'initplan-wrapped %.% "%"', r.tablename, r.policyname, r.policyname;
  end loop;
end;
$$;

-- Verification:
--   select count(*) from pg_policies
--   where schemaname='public'
--     and (coalesce(qual,'')||coalesce(with_check,'') like '%auth.uid()%')
--     and (coalesce(qual,'')||coalesce(with_check,'') not like '%SELECT auth.uid()%');
--   -- expect 0
