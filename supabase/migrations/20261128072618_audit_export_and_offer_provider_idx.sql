-- Follow-up to 20261128090100 (stress run 2026-11-27, docs/perf/2026-11-27-stress-all-apis).
-- Independent of 090100/090200: either order applies cleanly.

-- 1. Admin audit export (GET /api/audit/export) pages get_admin_action_logs with
--    ORDER BY created_at DESC, id DESC LIMIT/OFFSET, up to 10 pages per export.
--    The only created_at index is BRIN, which cannot serve an ordered scan, so
--    every page sorts the whole table. Each export also appends a log row, so the
--    table grows under load. Suspected cause of the c=200 break, NOT measured:
--    Phase 0 (local pg_stat_statements rerun) was blocked on Docker.
--    ponytail: OFFSET still walks skipped rows; keyset paging if exports outgrow 10k.
create index if not exists admin_action_logs_created_id_idx
  on audit.admin_action_logs (created_at desc, id desc);

-- 2. booking_offers.provider_id only has a partial index (status = 'pending').
--    The provider RLS branch (provider_id = auth.uid()) and the provider offer
--    history read every status, so non-pending lookups had no index.
create index if not exists booking_offers_provider_id_idx
  on public.booking_offers (provider_id);
