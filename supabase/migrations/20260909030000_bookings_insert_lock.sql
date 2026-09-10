-- Bookings INSERT is service-role only. The `booking customer insert` policy
-- (customer_id = auth.uid()) checked only the owner column, so any customer
-- could POST /rest/v1/bookings with forged total_pence/status/provider_id and
-- then /pay the doctored row. App writes go through createBooking(), which
-- inserts via the service-role client with server-computed money, so no app
-- code needs the session-client grant.
--
-- UPDATE/DELETE are already 0-row for session clients (policies dropped in
-- 0017_secure_job_start_and_completion); this closes the remaining write path.

revoke insert on public.bookings from anon, authenticated;
drop policy if exists "booking customer insert" on public.bookings;
