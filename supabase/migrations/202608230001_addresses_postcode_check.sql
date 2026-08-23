-- Enforce UK postcode format at the database level.
--
-- Why here and not just the client: the customer address form
-- (apps/customer/components/address-form.tsx) inserts directly from the
-- browser via supabase-js — there is no API route in between — so a
-- client-side check can never be the trust boundary. A non-UK postcode
-- (e.g. India's 700001) previously inserted cleanly with NULL lat/lng,
-- silently breaking radius-based provider matching.
--
-- Mirrors UK_POSTCODE_RE in packages/utils/src/format.ts:
--   /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i
-- (JS and SQL cannot share the constant; keep the two in sync.)

-- NOT VALID: enforces the constraint on all new INSERTs/UPDATEs immediately,
-- without scanning or rejecting pre-existing rows (manual test rows such as
-- '700001' would otherwise fail this migration). Once legacy rows are cleaned
-- up, tighten fully with:
--   ALTER TABLE public.addresses VALIDATE CONSTRAINT addresses_postcode_uk_format;
ALTER TABLE public.addresses
  ADD CONSTRAINT addresses_postcode_uk_format
  CHECK (postcode ~* '^[A-Z]{1,2}[0-9][A-Z0-9]?\s*[0-9][A-Z]{2}$')
  NOT VALID;
