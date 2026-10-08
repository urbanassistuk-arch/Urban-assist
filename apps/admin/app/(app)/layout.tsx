import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { Logo } from '@urban-assist/ui';
import { AdminBadgeIcon, LogOutIcon } from '@/components/icons/koboyo';
import { DesktopNav, MobileNav } from './nav-links';

function SearchForm({ className }: { className?: string }) {
  return (
    <form action="/search" role="search" className={className}>
      <label className="sr-only" htmlFor="global-search">
        Search users, bookings, tickets…
      </label>
      <input
        id="global-search"
        type="search"
        name="q"
        placeholder="Search users, bookings, tickets…"
        className="w-full rounded-xl border border-hairline bg-bg px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
      />
    </form>
  );
}

export default async function AdminAppLayout({ children }: { children: React.ReactNode }) {
  const sessionDb = await getSupabaseServer();
  const {
    data: { user },
  } = await sessionDb.auth.getUser();

  if (!user) redirect('/login');

  // Defence-in-depth behind middleware's requireAal2: an aal1 session (password
  // only, TOTP not yet verified) must never render admin pages even if the
  // middleware matcher ever misses this subtree.
  const { data: assurance } = await sessionDb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel !== 'aal2') redirect('/login?error=mfa_required');

  // All admin application data reads use the service-role client.
  const db = createServiceRole();
  const [{ data: profile }, kycPendingRes, { data: memberships }, chefNewRes] = await Promise.all([
    db.from('profiles').select('role, full_name, email').eq('id', user.id).single(),
    // Must match the /kyc list's filter exactly, or the badge promises work the
    // queue does not contain — it read 2 while the list showed 1.
    db
      .from('profiles')
      .select('id, provider_documents!inner(id)', { count: 'exact', head: true })
      .eq('role', 'provider')
      .eq('kyc_status', 'pending')
      .eq('registration_completed', true),
    (db as any)
      .from('admin_user_roles')
      .select('admin_roles!inner(code)')
      .eq('user_id', user.id),
    db
      .from('chef_bookings')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'requested'),
  ]);

  if (!profile || !memberships?.length) redirect('/login');

  const kycPending = kycPendingRes.count ?? 0;
  const chefNew = chefNewRes.count ?? 0;
  const identityName = profile.full_name ?? 'Admin';
  const identityEmail = profile.email ?? user.email ?? '';
  const identityRole = memberships[0]?.admin_roles?.code?.replaceAll('_', ' ') ?? 'admin';

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-surface-sunk">
      <a
        href="#main-content"
        className="sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:not-sr-only focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-ink focus:shadow-card"
      >
        Skip to main content
      </a>
      {/* MOBILE HEADER */}
      <header className="lg:hidden border-b border-hairline bg-white">
        <div className="flex items-center justify-between px-4 pt-3">
          <div className="flex items-center gap-2">
            <Logo className="h-6 w-6" />
            <span className="font-display text-sm font-bold text-ink">Urban Assist</span>
            <span className="rounded-md bg-accent/10 px-1.5 py-0.5 font-mono-utility text-[11px] font-bold uppercase tracking-widest text-accent-deep">
              Admin
            </span>
          </div>
          <span className="max-w-[35%] truncate text-[11px] text-muted font-mono">{identityEmail}</span>
        </div>
        <SearchForm className="px-4 py-2.5" />
      </header>

      {/* DESKTOP SIDEBAR */}
      <aside className="hidden lg:flex flex-col w-64 border-r border-hairline px-4 py-6 gap-1 shrink-0 bg-white h-full overflow-hidden">
        <div className="px-1 mb-5 flex items-center gap-2.5">
          <Logo className="h-7 w-7" />
          <div className="flex items-center gap-1.5">
            <span className="font-display text-base font-bold tracking-tight text-ink">Urban Assist</span>
            <span className="rounded-md bg-accent/10 px-1.5 py-0.5 font-mono-utility text-[11px] font-bold uppercase tracking-widest text-accent-deep">
              Admin
            </span>
          </div>
        </div>

        <SearchForm className="mb-3 w-full" />

        <div className="flex-1 overflow-y-auto min-h-0 -mr-2 pr-2">
          <DesktopNav kycPending={kycPending} chefNew={chefNew} />
        </div>

        <div className="mt-auto shrink-0">
          <div className="border-t border-hairline px-1 py-3">
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 border border-accent/20 text-accent-deep shrink-0">
                <AdminBadgeIcon className="h-6 w-auto" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-ink">{identityName}</p>
                <p className="truncate text-[11px] text-muted font-mono">{identityEmail}</p>
                <p className="truncate text-[11px] capitalize text-accent-deep font-medium">{identityRole}</p>
              </div>
            </div>
            <Link
              href="/settings/account"
              className="mt-2.5 inline-block text-[11px] font-medium text-accent-deep hover:underline"
            >
              Account & security →
            </Link>
          </div>
          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              id="admin-logout"
              className="tap flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm text-muted transition-colors hover:bg-danger/10 hover:text-danger focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40 focus-visible:ring-inset"
            >
              <LogOutIcon className="h-4 w-auto shrink-0" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* MAIN CONTENT AREA — sunk gutter so white bento tiles lift */}
      <main id="main-content" tabIndex={-1} className="flex-1 h-full overflow-y-auto p-6 pb-24 lg:p-8 lg:pb-8">
        <div className="mx-auto w-full max-w-[1200px]">{children}</div>
      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav aria-label="Admin mobile navigation" className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-white pb-[env(safe-area-inset-bottom)] pt-2 lg:hidden">
        <MobileNav kycPending={kycPending} />
      </nav>
    </div>
  );
}
