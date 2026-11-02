import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { AppShell, Logo, AnimatedIcon, type NavItem } from '@urban-assist/ui';
import { NotificationBell } from './notification-bell';
import { PushRegistrar } from './push-registrar';
import { OfflineBanner } from '../../components/offline-banner';
import { SavedCopyBanner } from '../../components/saved-copy-banner';
import { PresenceHeartbeat } from '../../components/presence-heartbeat';
import { OutboxReplayer } from '../../components/outbox-replayer';
import {
  Home01Icon,
  Calendar03Icon,
  Wallet01Icon,
  UserIcon,
  Settings02Icon,
} from '@hugeicons/core-free-icons';

// `match` claims the routes that are not themselves tab destinations (e.g. the
// seven Menu routes below). The Home tab is deliberately 1:1 with `/`: claiming
// /offers and /jobs too made one tab read active on three different screens,
// and on a phone with no breadcrumbs a lying highlight is worse than none.
const nav: NavItem[] = [
  {
    href: '/',
    label: 'Home',
    icon: <AnimatedIcon icon={Home01Icon} size={18} variant="bounce" />,
  },
  {
    href: '/schedule',
    label: 'Schedule',
    icon: <AnimatedIcon icon={Calendar03Icon} size={18} variant="bounce" />,
  },
  {
    href: '/earnings',
    label: 'Earnings',
    icon: <AnimatedIcon icon={Wallet01Icon} size={18} variant="bounce" />,
  },
  {
    href: '/services',
    label: 'My Services',
    icon: <AnimatedIcon icon={Settings02Icon} size={18} variant="spin" />,
  },
  // Documents lives under Menu, not as a sixth tab: six items at 390px squeezed
  // every target under the 44px minimum, and mobile bottom nav caps at five.
  {
    href: '/account',
    label: 'Menu',
    icon: <AnimatedIcon icon={UserIcon} size={18} variant="pulse" />,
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
      .select('role,kyc_status,registration_completed,is_online')
      .eq('id', user.id)
      .single(),
    db
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('profile_id', user.id)
      .is('read_at', null),
    // Deliberately NOT ['id', 'selfie', 'dbs'], even though DBS is now required for
    // approval. This gate decides who gets bounced out of the app entirely, and every
    // provider approved before 20260922104500 has no DBS on file — widening it here
    // would lock working providers out of jobs they have already accepted. DBS is
    // enforced at the approval boundary (admin_set_provider_vetting) and surfaced as a
    // prompt on /documents instead.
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
      brand={
        <span className="flex items-center gap-2">
          <Logo className="h-7 w-7" />
          <span className="font-display">Urban Assist</span>
          {/* accent-deep on the 10% ember tint is 4.18:1, and at 10px it is not
              large text — accent-deep-hover takes it to 5.82:1 at 11px. */}
          <span className="rounded-md bg-accent/10 px-1.5 py-0.5 font-mono-utility text-caption uppercase tracking-[0.14em] text-accent-deep-hover">
            Pro
          </span>
        </span>
      }
      wideRoutes={['/jobs']}
      headerRight={<NotificationBell initialUnread={count ?? 0} />}
    >
      <PushRegistrar />
      <OfflineBanner />
      <SavedCopyBanner />
      <OutboxReplayer />
      <PresenceHeartbeat initialOnline={Boolean(profile.is_online)} />
      {children}
    </AppShell>
  );
}
