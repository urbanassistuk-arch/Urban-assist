-- provider_services.price_pence was capped at 50000 (£500) by
-- 202607220002_add_client_validated_checks.sql, back when the catalogue was all
-- small hourly jobs. 202608140002_uk_benchmark_prices.sql then loaded real UK
-- benchmark rates, and 17 SKUs now sit above that cap (Full Roof Replacement at
-- £7,000 is the highest min_price). Since 202608020005 the column is *derived*
-- from service_skus.min_price_pence by trg_provider_service_price, so adding any
-- of those SKUs to a provider profile fails the check — provider onboarding
-- dead-ends on "Add a service".
--
-- The check is a unit-slip guard (pounds typed where pence belong), not a price
-- policy: what a customer pays comes from resolveServicePrice, and the catalogue
-- itself is locked to service_role by 202608020006. The ceiling only has to sit
-- above the catalogue's own top rate (max_price_pence peaks at £19,000) while
-- still catching a 100x fat-finger.

alter table public.provider_services
  drop constraint if exists provider_services_price_pence_bounds_check;

alter table public.provider_services
  add constraint provider_services_price_pence_bounds_check
  check (price_pence between 0 and 2000000);
