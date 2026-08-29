export const EVENT_TYPE_LABELS: Record<string, string> = {
  dinner_party: 'Dinner party',
  birthday: 'Birthday',
  corporate: 'Corporate event',
  wedding: 'Wedding',
  meal_prep: 'Weekly meal prep',
  other: 'Other',
};

export const SLOT_LABELS: Record<string, string> = {
  lunch: 'Lunch (12–3)',
  evening: 'Evening (5–8)',
  dinner: 'Dinner (8–11)',
};

export const VENUE_LABELS: Record<string, string> = {
  home_kitchen: 'Home kitchen',
  outdoor: 'Outdoor / terrace',
  community_hall: 'Community hall',
};

export const STATUSES = ['requested', 'quoted', 'confirmed', 'completed', 'cancelled'];

/** Tab labels per wireframe S5: "New" is the customer-facing word for requested. */
export const STATUS_TABS: Array<{ value: string; label: string }> = [
  { value: 'requested', label: 'New' },
  { value: 'quoted', label: 'Quoted' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];
