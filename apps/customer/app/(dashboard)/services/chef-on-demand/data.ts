// Content for the Chef on Demand landing page.
//
// Kept out of the component so the page file stays readable and so the FAQ
// array can be imported by the server component for FAQPage JSON-LD without
// pulling the whole client bundle in. Retyping the questions into the schema
// block is how the two drift apart. Derive, never duplicate.
//
// House style for every string here: no em-dashes, at most one middle-dot per
// line, and no sentence a hospitality brand would not say out loud.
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
 * Six confidence points, one purpose each, under twenty words apiece. The
 * first is the pillar the layout leads with; the other five run as a list
 * beside it. Language is hosting confidence, not feature inventory: closed
 * network, home-fit formats, concierge call, allergen care, local cover.
 * No entry may assert an identity, reference, hygiene or DBS check — none is
 * evidenced yet (Phase 0). Checks become re-earnable in Phase 3.
 */
export const FEATURES: Feature[] = [
  {
    icon: ChefHat,
    title: 'Cooking at London standard',
    body: 'Chefs from respected London dining rooms and private houses, cooking at this level every week.',
  },
  {
    icon: BadgeCheck,
    title: 'A closed, hand-matched network',
    body: 'Chefs chosen personally by our team from restaurant and private-household kitchens. Never an open list.',
  },
  {
    icon: CalendarRange,
    title: 'Shaped around your home',
    body: 'Supper for two or a landmark birthday, planned around your kitchen and your table.',
  },
  {
    icon: HeartHandshake,
    title: 'One calm planning call',
    body: 'Courses, timings and price settled with an event manager, then a direct introduction to your chef.',
  },
  {
    icon: ShieldCheck,
    title: 'Careful allergen practice',
    body: 'Allergy requirements designed into the menu, confirmed on the call and briefed on the night.',
  },
  {
    icon: MapPinned,
    title: 'London & the Home Counties',
    body: 'Greater London and the South East, seven days a week.',
  },
];

export interface Menu {
  /** Matches lib/chef.ts CUISINES; /book validates the param against it. */
  cuisine: string;
  title: string;
  /** One line that sells the evening, not the ingredients. */
  line: string;
  /** Three sample dishes. */
  dishes: [string, string, string];
  /** Public path in /images/chef/*.webp. */
  image: string;
}

/**
 * Eight hosting styles for a London & South East audience.
 * Every menu links to dedicated bespoke British home photography.
 */
export const MENUS: Menu[] = [
  {
    cuisine: 'Modern British',
    title: 'Modern British Dining',
    line: 'Seasonal, confident cooking for the table you already own.',
    dishes: ['Cured sea trout, cucumber & dill', 'Roast rump of lamb, spring greens & jus', 'Rhubarb & vanilla custard tart'],
    image: '/images/chef/modern-british.webp',
  },
  {
    cuisine: 'Italian',
    title: 'Italian Table',
    line: 'Long, generous and unhurried, the way Sunday lunch should feel.',
    dishes: ['Burrata with heritage tomatoes', 'Handmade tagliatelle, slow ragù', 'Cocoa-dusted tiramisu'],
    image: '/images/chef/italian.webp',
  },
  {
    cuisine: 'Mediterranean',
    title: 'Mediterranean Sharing Feast',
    line: 'Plates down the middle of the table, everyone reaching in.',
    dishes: ['Grilled halloumi, honey & thyme', 'Whole roast sea bass, salsa verde', 'Orange & almond cake'],
    image: '/images/chef/mediterranean.webp',
  },
  {
    cuisine: 'French Inspired',
    title: 'French-Inspired Dinner Party',
    line: 'Courses, candlelight, and a chef who has done this before.',
    dishes: ['Twice-baked cheese soufflé', 'Duck breast, cherry jus & potato fondant', 'Dark chocolate & salted caramel tart'],
    image: '/images/chef/french.webp',
  },
  {
    cuisine: 'Pan-Asian',
    title: 'Pan-Asian Small Plates',
    line: 'Lots of vibrant plates, arriving fresh as they are ready.',
    dishes: ['Crispy chicken gyoza', 'Fragrant Thai green curry', 'Sweet mango & coconut sticky rice'],
    image: '/images/chef/pan-asian.webp',
  },
  {
    cuisine: 'Live Grill',
    title: 'Live Grill & Summer Hosting',
    line: 'Coals lit in your garden, the chef at the grill all evening.',
    dishes: ['Charred seekh kebabs & flatbreads', 'Tandoori spiced chicken platter', 'Caramelised grilled pineapple'],
    image: '/images/chef/live-grill.webp',
  },
  {
    cuisine: 'Vegetarian Seasonal',
    title: 'Vegetarian Seasonal Table',
    line: 'Built around what is peak this month, never an afterthought.',
    dishes: ['Roasted heritage beetroot & goat’s curd', 'Wild mushroom & black truffle risotto', 'Poached pear, brown butter crumb'],
    image: '/images/chef/vegetarian.webp',
  },
  {
    cuisine: 'South Asian Celebration',
    title: 'South Asian Celebration Menu',
    line: 'A proper feast for landmark occasions, cooked fresh in your home.',
    dishes: ['Charcoal-grilled tandoori platter', 'Slow-cooked lamb biryani', 'Warm gulab jamun & cardamom syrup'],
    image: '/images/chef/south-asian.webp',
  },
];

export const STEPS = [
  {
    title: 'Tell us about the evening',
    body: 'Date, guests, tastes and postcode. Two minutes, free to enquire.',
  },
  {
    title: 'One call fixes menu and price',
    body: 'An event manager writes the menu with you and confirms one fixed price.',
  },
  {
    title: 'Host while we handle the rest',
    body: 'Your chef cooks fresh in your kitchen, serves, then leaves it spotless.',
  },
];

export interface Faq {
  q: string;
  a: string;
}

export const FAQS: Faq[] = [
  {
    q: 'What occasions do you cater for?',
    a: 'Dinner parties, birthdays, anniversaries, reunions, house parties and corporate dinners. Anything where you would rather host than cook.',
  },
  {
    q: 'What formats do you offer?',
    a: 'Cook-and-serve private dining, full event catering, weekly residencies, and larger celebration feasts. The format is agreed on the call.',
  },
  {
    q: 'Which styles of cooking are available?',
    a: 'Modern British, Italian, Mediterranean, French-inspired, Pan-Asian, live grill, vegetarian seasonal and South Asian celebration menus. They can be mixed across one evening.',
  },
  {
    q: 'Do you handle both small and large events?',
    a: 'Yes, from dinner for two to twenty or more. Larger events need a little more notice so the chef can plan prep and bring a helper.',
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
    a: 'Our chefs are chosen personally by our team from restaurant and private-household cooks we know. Every menu and fixed price is agreed with you on a free call before anything is confirmed.',
  },
  {
    q: 'How does pricing work?',
    a: 'Every event is priced personally on a free call, because no two menus are the same. The price is fixed before you confirm, and there is no payment until then.',
  },
  {
    q: "What if the chef isn't the right fit?",
    a: 'Tell us and we will adjust the menu or replace the chef quickly. Before the day, not after.',
  },
  {
    q: 'Can I speak to the chef before the event?',
    a: 'Yes. Once the menu is agreed and a chef is assigned, we introduce you directly.',
  },
  {
    q: 'Do chefs bring the ingredients?',
    a: 'Either way. The chef shops for the menu, or cooks with what you have in. Agreed on the call and reflected in the fixed price.',
  },
  {
    q: 'Can dishes be adapted for vegetarians or allergies?',
    a: 'Fully. Menus are written per event, so vegetarian, vegan, halal and allergy requirements are designed in from the start.',
  },
];

/**
 * Host-concern proof layer. Each promise answers a real worry: the kitchen,
 * the guests, the plan, the house. Concrete and believable, never brochure.
 */
export const PROMISES = [
  {
    title: 'Your kitchen left spotless',
    body: 'Worktops wiped, washing done, rubbish taken. You wake to a clean kitchen, not a catering aftermath.',
  },
  {
    title: 'We work with your kitchen',
    body: 'Range cooker or compact flat, gas or induction. Your chef asks about it on the call and adapts on the night.',
  },
  {
    title: 'Guests looked after, you seated',
    body: 'Courses timed, diets remembered, glasses noticed. A server can join larger tables so you stay hosting.',
  },
  {
    title: 'Talk everything through first',
    body: 'Timings, table layout, allergies, arrival. Agreed with your manager and chef before the day, not on it.',
  },
  {
    title: 'Allergies designed in early',
    body: 'Vegetarian, vegan, halal and allergies shaped into the menu from the start, with clear service on the night.',
  },
  {
    title: 'Calm and discreet in your home',
    body: 'Chefs used to private houses. Quiet arrival, tidy working, your household rhythm respected throughout.',
  },
];

/**
 * Landing labels for the DB enum in lib/chef.ts OCCASIONS (and the API Zod
 * enum). Values must be exact — a label posted as-is is rejected and the
 * visitor lands on an empty form. One label per value, no duplicates.
 */
export const ENQUIRY_TYPES = [
  { label: 'Private dinner party', value: 'dinner_party' },
  { label: 'Birthday or milestone', value: 'birthday' },
  { label: 'Wedding celebration', value: 'wedding' },
  { label: 'Corporate event', value: 'corporate' },
  { label: 'Weekly meal prep', value: 'meal_prep' },
  { label: 'Other — tell us on the call', value: 'other' },
];

export const LOCATIONS = [
  'Greater London',
  'Hampshire',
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
