// Content for the Chef on Demand landing page.
//
// Kept out of the component so the page file stays readable and so the FAQ
// array can be imported by the server component for FAQPage JSON-LD without
// pulling the whole client bundle in. Retyping the questions into the schema
// block is how the two drift apart — derive, never duplicate.
import {
  BadgeCheck,
  CalendarRange,
  ChefHat,
  HeartHandshake,
  MapPinned,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

/** Where the deep links land. One constant so no card can drift from the route. */
export const BOOK_PATH = '/services/chef-on-demand/book';

export interface Feature {
  icon: LucideIcon;
  title: string;
  body: string;
}

/**
 * Six cards. The last three carry the guarantees the previous hero showed as
 * chips — "no advance payment", "price fixed before you confirm" and "cancel
 * free until you confirm" are commitments we actually honour, so they move
 * into the body copy here rather than being dropped with the old layout.
 */
export const FEATURES: Feature[] = [
  {
    icon: ChefHat,
    title: 'Restaurant Pedigree',
    body: 'Chefs drawn from restaurants, hotels, event kitchens and private households — people who cook at this level every week, not occasional caterers.',
  },
  {
    icon: BadgeCheck,
    title: 'Vetted Chef Pool',
    body: 'Identity, right-to-work and reference checks before a chef ever takes an event. No exceptions, and no chef reaches your kitchen without them.',
  },
  {
    icon: CalendarRange,
    title: 'Flexible Booking Options',
    body: 'A one-off dinner, a weekly residency, or full catering for a celebration. Cancel free right up until you confirm — nothing is owed before then.',
  },
  {
    icon: HeartHandshake,
    title: 'Dedicated Planning Support',
    body: 'Your menu is agreed on a free call with our team, and the booking is tracked in real time from that call to the night itself.',
  },
  {
    icon: ShieldCheck,
    title: 'Food Quality Commitment',
    body: 'Every chef holds a current Food Hygiene Certificate and allergen training. Enhanced DBS checks where children or vulnerable guests are present.',
  },
  {
    icon: MapPinned,
    title: 'London & South East Coverage',
    body: 'From dinner for two to a feast for twenty or more, across London and the South East. Price is fixed on the call, before you confirm anything.',
  },
];

export interface Menu {
  /** Matches lib/chef.ts CUISINES — /book validates the param against it. */
  cuisine: string;
  title: string;
  dishes: string;
  /** Public path. Five reuse art already shipped under services/chef/. */
  image: string;
}

export const MENUS: Menu[] = [
  {
    cuisine: 'Bengali',
    title: 'Bengali Feast',
    dishes: 'Bhetki paturi, kosha mangsho with luchi, chingri malai curry, mishti doi & pantua.',
    image: '/images/services/chef/cuisine-bengali.webp',
  },
  {
    cuisine: 'Mughlai',
    title: 'Mughlai Banquet',
    dishes: 'Shami kebab, mutton biryani, chicken chaap, phirni.',
    image: '/images/services/chef/cuisine-mughlai.webp',
  },
  {
    cuisine: 'North Indian',
    title: 'North Indian Classics',
    dishes: 'Paneer tikka, dal makhani & butter naan, murgh makhani, gulab jamun.',
    image: '/images/services/chef/cuisine-north-indian.webp',
  },
  {
    cuisine: 'Continental',
    title: 'Continental Evening',
    dishes: 'Roast pumpkin soup, herb-grilled fish, chicken à la Kiev, chocolate mousse.',
    image: '/images/services/chef/cuisine-continental.webp',
  },
  {
    cuisine: 'Chinese',
    title: 'Hakka Chinese Night',
    dishes: 'Golden fried prawns, chilli chicken, mixed hakka noodles, darsaan.',
    image: '/images/services/chef/cuisine-chinese.webp',
  },
  {
    cuisine: 'Pan-Asian',
    title: 'Pan-Asian Small Plates',
    dishes: 'Chicken gyoza, Thai green curry, crispy chilli paneer, mango & sticky rice.',
    image: '/images/chef/pan-asian.webp',
  },
  {
    cuisine: 'Italian',
    title: 'An Italian Table',
    dishes: 'Bruschetta, handmade pasta, chicken saltimbocca, tiramisu.',
    image: '/images/chef/italian.webp',
  },
  {
    cuisine: 'Live Grill',
    title: 'Live Grill & Kebabs',
    dishes: 'Seekh kebab, tandoori platter, roomali roti, grilled pineapple.',
    image: '/images/chef/live-grill.webp',
  },
];

export const STEPS = [
  { title: 'Tell us your event', body: 'Date, guests, cuisine and venue — two minutes, no payment.' },
  { title: 'We call & fix menu + price', body: 'Our team calls you, agrees the menu and fixes the exact price.' },
  { title: 'Chef cooks, serves, cleans up', body: 'Your chef arrives, cooks in your kitchen and leaves it spotless.' },
];

/**
 * What the service actually promises. This replaced a dead "reviews will appear
 * here" line — an empty state is a poor thing to put on a flagship page when
 * there are real commitments to state instead.
 *
 * It also absorbs the four "What's included" chips the previous layout carried
 * (ingredients guidance, multi-cuisine menus, a helper on request, kitchen
 * cleanup) so none of those facts were lost when that row went.
 */
export const PROMISES = [
  {
    title: 'Built for homes, not halls',
    body: 'Your kitchen, your table, your evening — not a catering unit and a van of chafing dishes.',
  },
  {
    title: 'Menus tailored personally',
    body: 'Written for your guests on the call, across one cuisine or several. Nothing off a fixed list.',
  },
  {
    title: 'Kitchens left spotless',
    body: 'Your chef clears down and washes up. You should not be able to tell dinner was cooked there.',
  },
  {
    title: 'Speak to your chef first',
    body: 'Once the menu is agreed and a chef is assigned, you can talk to them before the night.',
  },
  {
    title: 'Ingredients handled your way',
    body: 'The chef shops for the menu, or cooks what you have in. Agreed on the call, priced accordingly.',
  },
  {
    title: 'Extra hands when needed',
    body: 'A helper or waiter for larger tables, so nobody at the party is carrying plates.',
  },
];

export interface Faq {
  q: string;
  a: string;
}

export const FAQS: Faq[] = [
  {
    q: 'What occasions do you cater for?',
    a: 'Dinner parties, birthdays, anniversaries, pujas, reunions, house parties and corporate dinners — anything where you would rather host than cook.',
  },
  {
    q: 'What types of chef services do you offer?',
    a: 'Cook-and-serve private dining, full event catering, weekly residencies, and larger celebration feasts. The format is agreed on the call.',
  },
  {
    q: 'Which cuisines can the chefs cook?',
    a: 'Bengali, Mughlai, North Indian, Continental, Hakka Chinese, Pan-Asian, Italian and live grill or kebabs — and they can be mixed across one menu on request.',
  },
  {
    q: 'Do you handle both small and large events?',
    a: 'Yes — from dinner for two to twenty or more guests. Larger events simply take a little more notice so the chef can plan prep and bring a helper if needed.',
  },
  {
    q: 'How quickly can a chef be arranged?',
    a: 'Usually within 48 hours, and sometimes same-day on weekdays, depending on which chefs are free for your date.',
  },
  {
    q: 'Do you offer last-minute bookings?',
    a: 'Yes, subject to who is available in the pool. Call as early as you can for a weekend date — those fill first.',
  },
  {
    q: 'Are the chefs verified?',
    a: 'Every chef passes identity, right-to-work and reference checks, and holds a current Food Hygiene Certificate and allergen training. Enhanced DBS checks apply where children or vulnerable guests are present.',
  },
  {
    q: 'How does pricing work?',
    a: 'Your event is priced personally on a free call, because no two menus are the same. The price is fixed before you confirm, and nothing is owed until then.',
  },
  {
    q: "What if the chef isn't the right fit?",
    a: 'Tell us and we will adjust the menu or replace the chef quickly. It is easier to fix before the day than to sit with a menu you are unsure about.',
  },
  {
    q: 'Can I speak to the chef before the event?',
    a: 'Yes — once the menu call is done and a chef is assigned to your date, we can put you in touch directly.',
  },
  {
    q: 'Do chefs bring the ingredients?',
    a: 'Either way works. We agree it on the call and it is reflected in the fixed price, so there is no separate bill to settle afterwards.',
  },
  {
    q: 'Can dishes be customised for vegetarians or allergies?',
    a: 'Fully. Menus are built per event, so vegetarian, vegan, jain, halal and allergy requirements are designed in rather than worked around.',
  },
];

/**
 * Labels are ours; values must match lib/chef.ts OCCASIONS, which /book
 * validates the `occasion` param against. A label posted as-is would fail that
 * check silently and the visitor would land on an empty form.
 */
export const ENQUIRY_TYPES = [
  { label: 'Private Dinner Party', value: 'dinner_party' },
  { label: 'Birthday or Milestone', value: 'birthday' },
  { label: 'Family Gathering or Feast', value: 'other' },
  { label: 'Anniversary', value: 'other' },
  { label: 'Corporate or Other', value: 'corporate' },
];

export const LOCATIONS = [
  'Greater London',
  'Essex',
  'Kent',
  'Surrey',
  'Hertfordshire',
  'Berkshire',
  'Buckinghamshire',
  'East Sussex',
  'West Sussex',
  'Rest of the South East',
];
