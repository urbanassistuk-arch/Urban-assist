-- Issue #95: promo_codes was world-readable. `promo public read` was qual:true for
-- {public}, and anon held SELECT on all 7 columns, so anyone with the publishable
-- key could enumerate every code, its value, remaining redemptions and expiry.
--
-- Signed-in reads are a product feature (account + saved pages list active offers,
-- book-flow validates a typed code), so authenticated keeps row-wide SELECT. The
-- only anon reader was the homepage banner, which runs server-side and moves to
-- service_role in the same change. Redemption is already service_role-only
-- (redeem_promo_code, #94), and the admin app runs on service_role throughout
-- (requireAdminRole returns createServiceRole()).

drop policy if exists "promo public read" on public.promo_codes;
create policy "promo authenticated read" on public.promo_codes
  for select to authenticated using (true);

revoke all on public.promo_codes from anon;
