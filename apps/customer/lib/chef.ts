// Chef on Demand shared vocabulary — form, status page, and API all read
// from here so labels and DB values can never drift.

export const TIME_SLOTS = [
  { value: 'lunch', label: 'Lunch (12–3)' },
  { value: 'evening', label: 'Evening (5–8)' },
  { value: 'dinner', label: 'Dinner (8–11)' },
] as const;

// UK-market list. These are cuisines, not places: Bengali, Mughlai and North
// Indian are all mainstream UK restaurant cuisines, so the catalogue stands on
// its own. Edit if the offer changes.
// chef_bookings.cuisine is `text[]` with no check constraint, so this list can
// change without a migration and old rows keep whatever they stored. It IS the
// allow-list /book validates the ?cuisine= deep link against, so a menu card on
// the landing page whose cuisine is missing here fails silently — the visitor
// lands on an empty form.
//
// Rebalanced 2026-09-14 for the London & South East market: the earlier list
// was five South Asian / East Asian cuisines plus three others, which made the
// service read as cuisine-narrow. These eight are hosting styles, not regional
// cuisines, with one broad South Asian celebration entry rather than four.
export const CUISINES = [
  'Modern British',
  'Italian',
  'Mediterranean',
  'French Inspired',
  'Pan-Asian',
  'Live Grill',
  'Vegetarian Seasonal',
  'South Asian Celebration',
];

// Values must match the chef_bookings event_type check constraint; labels
// mirror apps/admin chef-requests/labels.ts EVENT_TYPE_LABELS.
export const OCCASIONS = [
  { value: 'dinner_party', label: 'Dinner party' },
  { value: 'birthday', label: 'Birthday' },
  { value: 'corporate', label: 'Corporate event' },
  { value: 'wedding', label: 'Wedding' },
  { value: 'meal_prep', label: 'Weekly meal prep' },
  { value: 'other', label: 'Other' },
] as const;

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

/** True once a real ops number is provisioned — phone-first surfaces (S2
    landing "Call us") stay hidden rather than dialling the placeholder. */
export const HAS_BOOKING_MANAGER_PHONE = Boolean(process.env.NEXT_PUBLIC_SUPPORT_PHONE);

// WhatsApp escalation on the S4 status page. Honest-V1: no number provisioned
// yet, so this stays empty and the WhatsApp button simply doesn't render until
// the env var is set (digits only, international format, e.g. 447700900000).
export const BOOKING_MANAGER_WHATSAPP = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? '';

/** Columns the customer is allowed to read — chef_payout_pence and
    admin_notes are column-revoked, so select('*') would error. */
export const CHEF_CUSTOMER_COLUMNS =
  'id, status, event_type, event_date, time_slot, guest_count, cuisine, dishes_count, venue_type, helpers_count, address, postcode, notes, dietary_requirements, quoted_price_pence, quote_summary, assigned_chef, created_at, updated_at';
