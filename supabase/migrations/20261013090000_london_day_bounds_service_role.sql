-- 20261012200000 revoked EXECUTE on london_day_bounds from public without
-- granting it to service_role, so only the SECURITY DEFINER callers could use
-- it. The app never calls it directly, but daily-metrics.db.test.ts does to
-- compute its expected counts, and an admin-side report may want the same
-- window. Service role only; anon/authenticated stay revoked.
grant execute on function public.london_day_bounds(date) to service_role;
