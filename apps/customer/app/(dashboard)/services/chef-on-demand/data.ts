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
 * Six ideas, one purpose each. The first is the pillar the layout leads with;
 * the other five run as a list beside it. Three commitments the old hero showed
 * as chips — no advance, price fixed before you confirm, cancel free until then
 * — live in the bodies here rather than being lost with that layout.
 */
export const FEATURES: Feature[] = [
  {
    icon: ChefHat,
    title: 'Restaurant-calibre chefs',
    body: 'Chefs from restaurant kitchens, hotels and private households — people who cook at this standard every week, brought to your table for one evening.',
  },
  {
    icon: BadgeCheck,
    title: 'A verified chef pool',
    body: 'Identity, right to work and references checked before any chef takes an event. Small, curated, and closed to anyone we have not cooked with.',
  },
  {
    icon: CalendarRange,
    title: 'Flexible event formats',
    body: 'A dinner for two, a weekly residency, or full catering for a celebration. Cancel free right up until you confirm.',
  },
  {
    icon: HeartHandshake,
    title: 'Personal planning support',
    body: 'One call with our team agrees the menu, the chef and the price. From there the booking is tracked to the night.',
  },
  {
    icon: ShieldCheck,
    title: 'Food safety and allergen confidence',
    body: 'Current Food Hygiene Certificate and allergen training for every chef. Enhanced DBS where children or vulnerable guests are present.',
  },
  {
    icon: MapPinned,
    title: 'London & the South East',
    body: 'Across the capital and the Home Counties. Nothing is owed before you confirm, and the price you confirm is the price you pay.',
  },
];

export interface Menu {
  /** Matches lib/chef.ts CUISINES — /book validates the param against it. */
  cuisine: string;
  title: string;
  /** One line that sells the evening, not the ingredients. */
  line: string;
  /** Three at most. The card is an invitation, not a menu card. */
  dishes: [string, string, string];
  /**
   * Public path. Four reuse photographs already shipped; the rest carry the
   * gold placeholder until their file lands — see the prompt pack.
   */
  image: string;
}

/**
 * Eight hosting styles for a London & South East audience. Rebalanced
 * 2026-09-14: the previous set leaned on four South Asian menus and read as
 * cuisine-narrow. One broad celebration card now covers that ground and the
 * rest show range. Order matters — the first is the featured card.
 */
export const MENUS: Menu[] = [
  {
    cuisine: 'Modern British',
    title: 'Modern British Dining',
    line: 'Seasonal, confident cooking for the table you already own.',
    dishes: ['Cured trout, cucumber & dill', 'Roast rump of lamb, spring greens', 'Rhubarb & custard tart'],
    image: '/images/services/chef/cuisine-continental.webp',
  },
  {
    cuisine: 'Italian',
    title: 'Italian Table',
    line: 'Long, generous, unhurried — the way Sunday lunch should feel.',
    dishes: ['Burrata & heritage tomatoes', 'Handmade pappardelle, slow ragù', 'Tiramisu'],
    image: '/images/chef/italian.webp',
  },
  {
    cuisine: 'Mediterranean',
    title: 'Mediterranean Sharing Feast',
    line: 'Plates down the middle, everyone reaching in.',
    dishes: ['Grilled halloumi, honey & thyme', 'Whole roast sea bass, salsa verde', 'Orange & almond cake'],
    image: '/images/chef/mediterranean.webp',
  },
  {
    cuisine: 'French Inspired',
    title: 'French-Inspired Dinner Party',
    line: 'Courses, candlelight, and a chef who has done this before.',
    dishes: ['Twice-baked cheese soufflé', 'Duck breast, cherries & potato fondant', 'Chocolate & salted caramel tart'],
    image: '/images/chef/french.webp',
  },
  {
    cuisine: 'Pan-Asian',
    title: 'Pan-Asian Small Plates',
    line: 'Lots of little things, arriving as they are ready.',
    dishes: ['Chicken gyoza', 'Thai green curry', 'Mango & sticky rice'],
    image: '/images/chef/pan-asian.webp',
  },
  {
    cuisine: 'Live Grill',
    title: 'Live Grill & Summer Hosting',
    line: 'Coals lit in your garden, the chef at the grill all evening.',
    dishes: ['Seekh kebabs & flatbreads', 'Whole butterflied chicken', 'Grilled pineapple, lime & mint'],
    image: '/images/chef/live-grill.webp',
  },
  {
    cuisine: 'Vegetarian Seasonal',
    title: 'Vegetarian Seasonal Table',
    line: 'Built around what is good this month, not around what is missing.',
    dishes: ['Beetroot, goat’s curd & hazelnut', 'Wild mushroom & truffle risotto', 'Poached pear, brown butter crumb'],
    image: '/images/chef/vegetarian.webp',
  },
  {
    cuisine: 'South Asian Celebration',
    title: 'South Asian Celebration Menu',
    line: 'A proper feast for the big occasions — Bengali, Punjabi or Mughlai as you like.',
    dishes: ['Tandoori platter to share', 'Slow-cooked lamb biryani', 'Gulab jamun & pistachio kulfi'],
    image: '/images/services/chef/cuisine-north-indian.webp',
  },
];

export const STEPS = [
  { title: 'Tell us your event', body: 'Date, guests, cuisine and venue. Two minutes, no payment.' },
  { title: 'We call, and fix the menu and price', body: 'One call with our team agrees the menu and fixes the exact price.' },
  { title: 'Your chef cooks, serves and clears', body: 'They arrive, cook in your kitchen, and leave it as they found it.' },
];

export interface Faq {
  q: string;
  a: string;
}

export const FAQS: Faq[] = [
  {
    q: 'What occasions do you cater for?',
    a: 'Dinner parties, birthdays, anniversaries, reunions, house parties and corporate dinners — anything where you would rather host than cook.',
  },
  {
    q: 'What formats do you offer?',
    a: 'Cook-and-serve private dining, full event catering, weekly residencies, and larger celebration feasts. The format is agreed on the call.',
  },
  {
    q: 'Which styles of cooking are available?',
    a: 'Modern British, Italian, Mediterranean, French-inspired, Pan-Asian, live grill, vegetarian seasonal and South Asian celebration menus — and they can be mixed across one evening.',
  },
  {
    q: 'Do you handle both small and large events?',
    a: 'Yes — from dinner for two to twenty or more. Larger events need a little more notice so the chef can plan prep and bring a helper.',
  },
  {
    q: 'How quickly can a chef be arranged?',
    a: 'Usually within 48 hours, and sometimes same-day on weekdays, depending on who is free for your date.',
  },
  {
    q: 'Do you take last-minute bookings?',
    a: 'Yes, subject to availability. Weekend dates fill first, so call as early as you can.',
  },
  {
    q: 'How are the chefs vetted?',
    a: 'Identity, right to work and references, plus a current Food Hygiene Certificate and allergen training. Enhanced DBS checks apply where children or vulnerable guests are present.',
  },
  {
    q: 'How does pricing work?',
    a: 'Every event is priced personally on a free call, because no two menus are the same. The price is fixed before you confirm, and nothing is owed until then.',
  },
  {
    q: "What if the chef isn't the right fit?",
    a: 'Tell us and we will adjust the menu or replace the chef quickly — before the day, not after.',
  },
  {
    q: 'Can I speak to the chef before the event?',
    a: 'Yes. Once the menu is agreed and a chef is assigned, we introduce you directly.',
  },
  {
    q: 'Do chefs bring the ingredients?',
    a: 'Either way. The chef shops for the menu, or cooks with what you have in — agreed on the call and reflected in the fixed price.',
  },
  {
    q: 'Can dishes be adapted for vegetarians or allergies?',
    a: 'Fully. Menus are written per event, so vegetarian, vegan, halal and allergy requirements are designed in from the start.',
  },
];

/**
 * What the service actually promises. This is the proof section: no ratings we
 * do not have, no reviews we have not earned yet — the commitments themselves.
 * It also carries the four facts the old "What's included" row held
 * (ingredients, multi-cuisine menus, a helper on request, kitchen cleanup).
 */
export const PROMISES = [
  {
    title: 'Built for homes, not halls',
    body: 'Your kitchen, your table, your evening. Not a catering unit and a van of chafing dishes.',
  },
  {
    title: 'Menus written personally',
    body: 'Composed for your guests on the call, across one style or several. Nothing off a fixed list.',
  },
  {
    title: 'Kitchens left spotless',
    body: 'Your chef clears down and washes up. By the end you should not be able to tell dinner was cooked there.',
  },
  {
    title: 'Speak to your chef before the night',
    body: 'Once the menu is agreed and a chef assigned, we introduce you directly.',
  },
  {
    title: 'Ingredients handled your way',
    body: 'The chef shops for the menu, or cooks with what you have in. Agreed on the call, priced accordingly.',
  },
  {
    title: 'Extra hands when needed',
    body: 'A helper or waiter for larger tables, so nobody at the party is carrying plates.',
  },
];

/**
 * Labels are ours; values must match lib/chef.ts OCCASIONS, which /book
 * validates the `occasion` param against. A label posted as-is would fail that
 * check silently and the visitor would land on an empty form.
 */
export const ENQUIRY_TYPES = [
  { label: 'Private dinner party', value: 'dinner_party' },
  { label: 'Birthday or milestone', value: 'birthday' },
  { label: 'Family gathering or feast', value: 'other' },
  { label: 'Anniversary', value: 'other' },
  { label: 'Corporate or other', value: 'corporate' },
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
