-- set_provider_service_price (202608020005) derives provider_services.price_pence
-- from the SKU only when the row is written, so the benchmark reprice in
-- 202608140002 left existing rows displaying the old figure while checkout
-- (resolveServicePrice) already charges the new one. Resync the stored copies.
--
-- ponytail: one-shot resync. If catalogue prices start changing routinely, move
-- this into a trigger on service_skus instead of repeating the migration.
update public.provider_services ps
set price_pence = s.min_price_pence
from public.service_skus s
where ps.sku_id = s.id
  and s.is_active
  and ps.price_pence <> s.min_price_pence;
