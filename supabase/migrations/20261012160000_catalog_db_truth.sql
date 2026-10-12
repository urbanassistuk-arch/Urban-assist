-- PR5 (admin 16-module plan, phase 2 — module 2, catalogue).
--
-- The DB becomes the source of truth for the service catalogue. Until now
-- apps/customer/lib/services-data.ts was the source and scripts/seed-service-skus.mjs
-- overwrote admin edits on every run; from here the TS file is a one-time
-- import fixture (scripts/catalog-import.mjs) and the admin app edits rows.
--
-- Schema needed for that:
--   service_subcategories.is_active   deactivate a subcategory without deleting
--                                      it (SKUs/bookings/provider_services still
--                                      reference it). Filtered in the customer
--                                      tree read, not by RLS.
--   image_url on category/subcategory/sku   admin-uploaded art; the slug-named
--                                      files in /images/services stay the fallback.
--   bucket service-media               public read, 2 MiB, image-only, written by
--                                      the service role from the admin upload route.

alter table public.service_subcategories
  add column if not exists is_active boolean not null default true;
alter table public.service_categories
  add column if not exists image_url text check (image_url is null or image_url like 'https://%');
alter table public.service_subcategories
  add column if not exists image_url text check (image_url is null or image_url like 'https://%');
alter table public.service_skus
  add column if not exists image_url text check (image_url is null or image_url like 'https://%');

-- Bucket + public read, same shape as avatars (202607240001 + 0008 + 20260909040000).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('service-media', 'service-media', true, 2097152, '{image/jpeg,image/png,image/webp}')
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "service-media public read" on storage.objects;
create policy "service-media public read" on storage.objects
  for select using (bucket_id = 'service-media');
-- No insert/update/delete policy on purpose: only the service role (admin
-- upload route) writes here. The anon/authenticated storage grants are the
-- platform defaults; without a policy every client write is rejected.
