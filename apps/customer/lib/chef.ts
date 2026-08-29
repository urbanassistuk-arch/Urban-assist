// Chef on Demand shared vocabulary — form, status page, and API all read
// from here so labels and DB values can never drift.

export const TIME_SLOTS = [
  { value: 'lunch', label: 'Lunch (12–3)' },
  { value: 'evening', label: 'Evening (5–8)' },
  { value: 'dinner', label: 'Dinner (8–11)' },
] as const;

// Kolkata-market list — edit if target market changes
export const CUISINES = ['Bengali', 'North Indian', 'Chinese', 'Continental', 'Mughlai'];

export const VENUES = [
  { value: 'home_kitchen', label: 'Home kitchen' },
  { value: 'outdoor', label: 'Outdoor / terrace' },
  { value: 'community_hall', label: 'Community hall' },
] as const;

export const CHEF_STATUSES = ['requested', 'quoted', 'confirmed', 'completed', 'cancelled'] as const;
export type ChefStatus = (typeof CHEF_STATUSES)[number];

// ponytail: no ops phone number exists yet; env var with a visible placeholder
// so the tel: link works the moment the number is provisioned.
export const BOOKING_MANAGER_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? '+447700900000';

// WhatsApp escalation on the S4 status page. Honest-V1: no number provisioned
// yet, so this stays empty and the WhatsApp button simply doesn't render until
// the env var is set (digits only, international format, e.g. 919812345678).
export const BOOKING_MANAGER_WHATSAPP = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? '';

/** Columns the customer is allowed to read — chef_payout_pence and
    admin_notes are column-revoked, so select('*') would error. */
export const CHEF_CUSTOMER_COLUMNS =
  'id, status, event_type, event_date, time_slot, guest_count, cuisine, dishes_count, venue_type, helpers_count, address, postcode, notes, dietary_requirements, quoted_price_pence, quote_summary, assigned_chef, created_at, updated_at';
