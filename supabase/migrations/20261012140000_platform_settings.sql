-- PR3 (admin 16-module plan, phase 1 — platform configuration + force update).
--
-- One key/value table for settings that must change without a deploy. Two
-- keys ship with it; more are a seed row away:
--   maintenance    {customer: bool, provider: bool, message: text}  (public)
--   min_build_time {customer: epoch_ms, provider: epoch_ms}          (public)
-- Each app is built with NEXT_PUBLIC_BUILD_TIME = Date.now(); a client whose
-- build time is older than min_build_time shows a "reload" banner, and a
-- maintenance flag shows a full-screen notice. Public rows are readable by
-- anon/authenticated (the apps poll them unauthenticated); writes are
-- service_role only (admin super_admin action).

create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

alter table public.platform_settings enable row level security;

drop policy if exists "platform settings public read" on public.platform_settings;
create policy "platform settings public read" on public.platform_settings
  for select to anon, authenticated using (is_public);

-- Hosted Supabase auto-grants anon/authenticated full DML on new tables and
-- `revoke ... from public` is a no-op, so the roles are named.
revoke all on table public.platform_settings from anon, authenticated;
grant select on table public.platform_settings to anon, authenticated;
grant all on table public.platform_settings to service_role;

insert into public.platform_settings (key, value, is_public) values
  ('maintenance', '{"customer": false, "provider": false, "message": ""}'::jsonb, true),
  ('min_build_time', '{"customer": 0, "provider": 0}'::jsonb, true)
on conflict (key) do nothing;
