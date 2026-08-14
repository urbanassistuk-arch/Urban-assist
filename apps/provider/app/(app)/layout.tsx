import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { AppShell, type NavItem } from '@urban-assist/ui';
import { NotificationBell } from './notification-bell';
import { PushRegistrar } from './push-registrar';
import { Briefcase, CalendarDays, Wallet, UserRound, Settings } from 'lucide-react';

// `match` claims the routes that are not themselves tab destinations. Without it
// 14 of the 20 in-app routes highlighted nothing at all.
const nav: NavItem[] = [
  {
    href: '/',
    label: 'Requests',
    icon: <Briefcase className="h-4 w-4" />,
    match: ['/offers', '/jobs'],
  },
  { href: '/schedule', label: 'Schedule', icon: <CalendarDays className="h-4 w-4" /> },
  { href: '/earnings', label: 'Earnings', icon: <Wallet className="h-4 w-4" /> },
  { href: '/services', label: 'My Services', icon: <Settings className="h-4 w-4" /> },
  // Documents lives under Menu, not as a sixth tab: six items at 390px squeezed
  // every target under the 44px minimum, and mobile bottom nav caps at five.
  {
    href: '/account',
    label: 'Menu',
    icon: <UserRound className="h-4 w-4" />,
    match: ['/documents', '/notifications', '/performance', '/training', '/settings', '/help', '/profile'],
  },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  // Provider profile sanity check.
  const [{ data: profile }, { count }, { data: docs }, { count: serviceCount }] = await Promise.all([
    db
      .from('profiles')
      .select('role,kyc_status,registration_completed')
      .eq('id', user.id)
      .single(),
    db
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('profile_id', user.id)
      .is('read_at', null),
    db
      .from('provider_documents')
      .select('doc_type')
      .eq('provider_id', user.id)
      .in('doc_type', ['id', 'selfie']),
    db
      .from('provider_services')
      .select('*', { count: 'exact', head: true })
      .eq('provider_id', user.id),
  ]);
  if (!profile) redirect('/register');
  if (profile.role !== 'provider') redirect('/api/auth/wrong-app');

  // Onboarding walls — /register and /onboarding/* live outside this route
  // group, so no loop. Order: register → identity documents → services.
  if (!profile.registration_completed) redirect('/register');
  const docTypes = new Set((docs ?? []).map((d) => d.doc_type));
  if (!docTypes.has('id') || !docTypes.has('selfie')) redirect('/onboarding');
  if (!serviceCount) redirect('/onboarding/services');

  return (
    <AppShell
      nav={nav}
      brand="Urban Assist Pro"
      headerRight={<NotificationBell initialUnread={count ?? 0} />}
    >
      <PushRegistrar />
      {children}
    </AppShell>
  );
}
