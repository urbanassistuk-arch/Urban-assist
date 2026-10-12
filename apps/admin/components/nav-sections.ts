import {
  Bell,
  LayoutDashboard,
  Users,
  Briefcase,
  ShieldCheck,
  TicketCheck,
  ScrollText,
  MoreHorizontal,
  Wallet,
  CalendarDays,
  Star,
  BarChart3,
  Tag,
  Percent,
  LayoutGrid,
  UserRound,
  GraduationCap,
  ChefHat,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export type NavSection = {
  label: string;
  items: NavItem[];
};

export const navSections: NavSection[] = [
  {
    label: 'Operations',
    items: [
      { href: '/', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/bookings', label: 'Bookings', icon: Briefcase },
      { href: '/chef-requests', label: 'Chef Requests', icon: ChefHat },
      { href: '/scheduling', label: 'Scheduling', icon: CalendarDays },
      { href: '/services', label: 'Services', icon: LayoutGrid },
    ],
  },
  {
    label: 'People',
    items: [
      { href: '/providers', label: 'Providers', icon: Users },
      { href: '/customers', label: 'Customers', icon: UserRound },
      { href: '/staff', label: 'Staff', icon: Users },
      { href: '/kyc', label: 'KYC Queue', icon: ShieldCheck },
      { href: '/training', label: 'Training', icon: GraduationCap },
    ],
  },
  {
    label: 'Commerce',
    items: [
      { href: '/financials', label: 'Financials', icon: Wallet },
      { href: '/pricing', label: 'Pricing', icon: Percent },
      { href: '/promotions', label: 'Promotions', icon: Tag },
    ],
  },
  {
    label: 'Insight',
    items: [
      { href: '/ratings', label: 'Ratings', icon: Star },
      { href: '/analytics', label: 'Analytics', icon: BarChart3 },
      { href: '/audit', label: 'Audit Logs', icon: ScrollText },
    ],
  },
  {
    label: 'Support',
    items: [
      { href: '/tickets', label: 'Tickets', icon: TicketCheck },
      { href: '/notifications', label: 'Notifications', icon: Bell },
    ],
  },
];

export const mobileNav: NavItem[] = [
  { href: '/', label: 'Home', icon: LayoutDashboard },
  { href: '/kyc', label: 'KYC', icon: ShieldCheck },
  { href: '/tickets', label: 'Tickets', icon: TicketCheck },
  { href: '/more', label: 'More', icon: MoreHorizontal },
];

export function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' || pathname === '/dashboard' : pathname.startsWith(href);
}
