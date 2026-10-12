-- PR6: service_categories.color was validated by CategoryInput (PR5) but the
-- column never existed, so every admin category insert/update failed (42703).
-- 6-digit hex only: consumers append alpha suffixes (see palette v2).
alter table public.service_categories
  add column if not exists color text
  check (color is null or color ~ '^#[0-9a-fA-F]{6}$');
