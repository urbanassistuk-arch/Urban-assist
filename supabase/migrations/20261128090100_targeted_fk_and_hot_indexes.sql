-- Phase 3: Drop confirmed duplicate leftmost-prefix indexes, add targeted
-- foreign-key indexes for joins / RLS EXISTS / CASCADE checks, and add
-- partial/composite indexes tailored to hot homepage, catalog, and cron paths.

-- 1. Drop redundant leftmost-prefix indexes (covered by existing composite UNIQUE indexes).
drop index if exists public.service_skus_subcategory_idx;
drop index if exists public.service_subcategories_category_idx;

-- 2. Targeted foreign-key indexes.
create index if not exists bookings_address_id_idx
  on public.bookings (address_id);

create index if not exists bookings_category_id_idx
  on public.bookings (category_id);

create index if not exists bookings_promo_code_id_idx
  on public.bookings (promo_code_id);

create index if not exists bookings_provider_service_id_idx
  on public.bookings (provider_service_id);

create index if not exists bookings_service_sku_id_idx
  on public.bookings (service_sku_id);

create index if not exists booking_items_service_sku_id_idx
  on public.booking_items (service_sku_id);

create index if not exists provider_services_sku_id_idx
  on public.provider_services (sku_id);

create index if not exists reviews_author_id_idx
  on public.reviews (author_id);

create index if not exists payouts_provider_id_idx
  on public.payouts (provider_id);

create index if not exists messages_sender_id_idx
  on public.messages (sender_id);

create index if not exists support_tickets_booking_id_idx
  on public.support_tickets (booking_id);

create index if not exists support_tickets_raised_by_idx
  on public.support_tickets (raised_by);

create index if not exists support_ticket_messages_author_id_idx
  on public.support_ticket_messages (author_id);

create index if not exists fcm_tokens_profile_id_idx
  on public.fcm_tokens (profile_id);

create index if not exists availability_slots_provider_id_idx
  on public.availability_slots (provider_id);

create index if not exists time_off_provider_id_idx
  on public.time_off (provider_id);

create index if not exists favorites_provider_id_idx
  on public.favorites (provider_id);

create index if not exists promo_redemptions_customer_id_idx
  on public.promo_redemptions (customer_id);

create index if not exists booking_start_codes_customer_id_idx
  on public.booking_start_codes (customer_id);

create index if not exists chef_bookings_booking_id_idx
  on public.chef_bookings (booking_id);

create index if not exists provider_job_events_provider_id_idx
  on public.provider_job_events (provider_id);

create index if not exists booking_integration_outbox_booking_id_idx
  on public.booking_integration_outbox (booking_id);

create index if not exists notification_delivery_outbox_profile_id_idx
  on public.notification_delivery_outbox (profile_id);

create index if not exists pricing_modifiers_category_id_idx
  on public.pricing_modifiers (category_id);

create index if not exists promo_codes_category_id_idx
  on public.promo_codes (category_id);

create index if not exists refunds_ticket_id_idx
  on public.refunds (ticket_id);

create index if not exists admin_user_roles_role_id_idx
  on public.admin_user_roles (role_id);

create index if not exists referrals_owner_id_idx
  on public.referrals (owner_id);

create index if not exists referrals_redeemed_by_idx
  on public.referrals (redeemed_by);

create index if not exists analytics_events_profile_id_idx
  on public.analytics_events (profile_id);

-- 3. Partial / composite indexes matching hot customer, catalog, and cron queries.
create index if not exists provider_services_active_created_idx
  on public.provider_services (created_at desc)
  where is_active = true;

create index if not exists profiles_top_pros_idx
  on public.profiles (rating_avg desc, rating_count desc)
  where role = 'provider'::public.user_role
    and kyc_status = 'approved'::public.kyc_status
    and rating_count > 0;

create index if not exists reviews_public_recent_idx
  on public.reviews (created_at desc)
  where direction = 'customer_to_provider'::public.review_direction
    and hidden_at is null;

create index if not exists promo_codes_home_active_idx
  on public.promo_codes (created_at desc)
  where is_active = true
    and show_on_home = true;

create index if not exists service_skus_active_sort_idx
  on public.service_skus (sort_order)
  where is_active = true;

create index if not exists service_categories_visible_sort_idx
  on public.service_categories (sort_order)
  where is_customer_visible = true;

create index if not exists booking_offers_pending_responds_by_idx
  on public.booking_offers (responds_by)
  where status = 'pending'::public.offer_status;

create index if not exists notifications_retry_queue_idx
  on public.notifications (last_delivery_attempt_at nulls first, created_at)
  where delivery_status = any (array['pending'::text, 'failed'::text]);
