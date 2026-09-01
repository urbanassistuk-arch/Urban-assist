-- Issue #99 item 4: four tables have RLS enabled with zero policies. That is
-- deny-all for anon/authenticated while service_role bypasses RLS — which is
-- the INTENDED state, not an omission. The advisor flags them
-- (rls_enabled_no_policy, INFO), and the risk is that someone "fixes" the lint
-- by adding a permissive policy. Pin the intent on the tables themselves.

comment on table public.commission_rules is
  'RLS deny-all on purpose (#99): service_role only. Do not add a permissive policy to satisfy the rls_enabled_no_policy lint.';
comment on table public.pricing_modifiers is
  'RLS deny-all on purpose (#99): service_role only — pricing is computed server-side (/api net-price, booking create). Do not add a permissive policy.';
comment on table public.stripe_webhook_events is
  'RLS deny-all on purpose (#99): written by the Stripe webhook route with service_role. Do not add a permissive policy.';
comment on table public.training_quiz_questions is
  'RLS deny-all on purpose (#99): served through service_role paths so answers never reach the client. Do not add a permissive policy.';
