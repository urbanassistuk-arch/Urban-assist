-- #96 follow-up: the auth.uid() sweep left one straggler — `audit_log
-- service_insert` uses auth.role(), which the pattern did not match. Last
-- remaining auth_rls_initplan lint (35 -> 1 -> 0).

alter policy "audit_log service_insert" on public.audit_log
  with check ((select auth.role()) = 'service_role');
