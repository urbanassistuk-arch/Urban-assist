'use client';
import * as React from 'react';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { Card, Badge, Button, LinkButton, PageSkeleton } from '@urban-assist/ui';
import { ukDateTime } from '@urban-assist/lib';
import { SUPPORT_EMAIL, SUPPORT_HOURS, SUPPORT_SLA } from '@urban-assist/utils';
import { SupportForm } from './support-form';
import { CrisisCard } from '@/components/crisis-card';
import Link from 'next/link';
import { Search, CalendarClock, CreditCard, ShieldAlert, Mail, ArrowLeft, ThumbsUp, Settings } from 'lucide-react';
import { FAQS } from './faqs';

const TOPIC_CARD =
  'tap flex w-full items-start gap-3 rounded-xl border border-hairline bg-white p-4 text-left shadow-card transition hover:border-accent focus-visible:border-accent focus-visible:outline-none';

interface Ticket {
  id: string;
  category: string;
  description: string;
  status: string;
  created_at: string;
}

const ticketTone: Record<string, 'accent' | 'success' | 'muted' | 'danger'> = {
  open: 'accent',
  in_review: 'accent',
  resolved: 'success',
  closed: 'muted',
};

export default function HelpClient() {
  // null while the auth check is in flight. The FAQ renders regardless — this
  // page is the one answering "Who are the professionals?" and "How do refunds
  // work?" for prospects, so gating the whole render on a browser-side
  // getUser() would serve a crawler a skeleton and nothing else.
  const [authed, setAuthed] = React.useState<boolean | null>(null);
  const [tickets, setTickets] = React.useState<Ticket[]>([]);
  const [searchQuery, setSearchQuery] = React.useState('');
  const searchRef = React.useRef<HTMLInputElement>(null);

  // Client-fetched, so a submitted ticket must be re-fetched here — a
  // router.refresh() only re-renders the server tree and never touched it.
  const loadTickets = React.useCallback(async (userId: string) => {
    const { data: t } = await supabase()
      .from('support_tickets')
      .select('id, category, description, status, created_at')
      .eq('raised_by', userId)
      .order('created_at', { ascending: false })
      .limit(20);
    setTickets(t ?? []);
  }, []);

  const [userId, setUserId] = React.useState<string | null>(null);

  React.useEffect(() => {
    async function loadData() {
      try {
        const sb = supabase();
        const { data: { user: authUser } } = await sb.auth.getUser();
        if (!authUser) {
          setAuthed(false);
          return;
        }
        setAuthed(true);
        setUserId(authUser.id);
        await loadTickets(authUser.id);
      } catch (err) {
        console.error('Failed to load tickets', err instanceof Error ? err.message : err);
        setAuthed(false);
      }
    }
    loadData();
  }, [loadTickets]);

  function pickTopic(query: string) {
    setSearchQuery(query);
    searchRef.current?.focus();
  }

  const filteredFaqs = React.useMemo(() => {
    if (!searchQuery.trim()) return FAQS;
    const q = searchQuery.toLowerCase();
    return FAQS.filter(
      (f) =>
        f.q.toLowerCase().includes(q) ||
        f.a.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  return (
    <div className="space-y-6 py-2">
      {/* Mobile back header */}
      <header className="flex items-center justify-between lg:block">
        <Link href="/" className="tap flex items-center gap-1 text-sm font-bold text-muted hover:text-ink lg:hidden">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <h1 className="font-display text-base font-bold text-ink lg:mt-2 lg:text-title lg:font-extrabold lg:tracking-tight">
          Help and support
        </h1>
        <div className="w-10 lg:hidden" />
        <p className="hidden font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep lg:block">
          Support
        </p>
        <p className="mt-1 hidden text-sm text-muted lg:block">Find answers or get in touch with the team.</p>
      </header>

      {/* Search Help Articles */}
      <div className="relative">
        <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted">
          <Search className="h-4 w-4" />
        </span>
        <input
          ref={searchRef}
          type="text"
          aria-label="Search help articles" placeholder="Search help articles (e.g. Cancel booking, Refund)..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="tap w-full rounded-xl border border-hairline bg-white pl-10 pr-4 py-3 text-base text-ink focus:border-ink focus:outline-none shadow-card"
        />
      </div>

      {/* Common Topics Grid */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold text-muted uppercase tracking-wider pl-0.5">Common topics</h2>
        {/* Real controls, not clickable Cards: the filter topics are buttons
            (they change page state), the navigation topics are links. */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <button type="button" onClick={() => pickTopic('Booking')} className={TOPIC_CARD}>
            <CalendarClock className="h-5 w-5 text-accent shrink-0 mt-0.5" aria-hidden />
            <span>
              <span className="block font-bold text-sm text-ink">Booking issues</span>
              <span className="block text-xs text-muted mt-1 leading-normal">Reschedule, cancel and manage bookings.</span>
            </span>
          </button>

          <button type="button" onClick={() => pickTopic('Refund')} className={TOPIC_CARD}>
            <CreditCard className="h-5 w-5 text-accent shrink-0 mt-0.5" aria-hidden />
            <span>
              <span className="block font-bold text-sm text-ink">Payment and refunds</span>
              <span className="block text-xs text-muted mt-1 leading-normal">Card and cash payments, refunds and receipts.</span>
            </span>
          </button>

          <button type="button" onClick={() => pickTopic('vetting')} className={TOPIC_CARD}>
            <ShieldAlert className="h-5 w-5 text-accent shrink-0 mt-0.5" aria-hidden />
            <span>
              <span className="block font-bold text-sm text-ink">Trust and safety</span>
              <span className="block text-xs text-muted mt-1 leading-normal">Vetting, secure start codes and safety.</span>
            </span>
          </button>

          <Link href="/reviews" className={TOPIC_CARD}>
            <ThumbsUp className="h-5 w-5 text-accent shrink-0 mt-0.5" aria-hidden />
            <span>
              <span className="block font-bold text-sm text-ink">Provider feedback</span>
              <span className="block text-xs text-muted mt-1 leading-normal">Leave reviews and rate your professional.</span>
            </span>
          </Link>

          <Link href="/account" className={TOPIC_CARD}>
            <Settings className="h-5 w-5 text-accent shrink-0 mt-0.5" aria-hidden />
            <span>
              <span className="block font-bold text-sm text-ink">Account settings</span>
              <span className="block text-xs text-muted mt-1 leading-normal">Profile, addresses, payments and privacy.</span>
            </span>
          </Link>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold text-muted uppercase tracking-wider pl-0.5">Frequently asked questions</h2>
        {filteredFaqs.length === 0 ? (
          <p className="text-xs text-muted py-4 pl-0.5">No articles match “{searchQuery}”. Try refund or cancel.</p>
        ) : (
          <Card className="divide-y divide-hairline p-0 bg-white border border-hairline rounded-xl shadow-card overflow-hidden">
            {filteredFaqs.map((f) => (
              <details key={f.q} className="group px-5 py-4 transition hover:bg-bg/10">
                <summary className="cursor-pointer list-none text-sm font-bold text-ink flex items-center justify-between marker:hidden">
                  <span>{f.q}</span>
                  <span className="text-xs text-muted font-mono-utility font-normal group-open:rotate-180 transition-transform">
                    ▼
                  </span>
                </summary>
                <p className="mt-2.5 text-xs sm:text-sm text-muted leading-relaxed">{f.a}</p>
              </details>
            ))}
          </Card>
        )}
      </section>

      {/* Still Stuck? Contact Support */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold text-muted uppercase tracking-wider pl-0.5">Still need help?</h2>
        <div className="grid grid-cols-1 gap-4">
          {/* Live chat is not built, and the old Call Support card listed a
              dummy 0800 number a customer could actually dial. Email is the
              one contact route that works; the call card returns with a real
              number. */}
          <Card className="border border-hairline p-4 rounded-xl bg-white shadow-card text-center space-y-2">
            <Mail className="h-5 w-5 text-accent-deep mx-auto" />
            <h3 className="font-bold text-sm text-ink">Email us</h3>
            <p className="text-xs text-muted">
              {SUPPORT_EMAIL} · {SUPPORT_HOURS}. {SUPPORT_SLA}
            </p>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="block w-full mt-2 md:mx-auto md:max-w-xs">
              <Button size="sm" variant="outline" className="w-full">
                Send email
              </Button>
            </a>
          </Card>
        </div>
      </section>

      {/* Raising a ticket and reading your own history both need an account.
          Guests get the FAQ and the email route above; the skeleton covers the
          auth check so the section does not pop in for a signed-in customer. */}
      {authed === null ? (
        <div className="pt-4 pb-12 border-t border-hairline mt-6">
          <PageSkeleton variant="list" rows={3} />
        </div>
      ) : !authed ? (
        <section className="pt-4 pb-12 border-t border-hairline mt-6 space-y-3">
          <h2 className="font-display text-lg font-bold text-ink">How can we help?</h2>
          <p className="text-sm text-muted">
            Sign in to raise a support ticket and track its progress.
          </p>
          <LinkButton href="/login?redirect=/help" size="sm" variant="outline" className="inline-block">Sign in</LinkButton>
        </section>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-4 pb-12 border-t border-hairline mt-6">
        {/* Left Column: Form */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-ink">How can we help?</h2>
          <SupportForm onSubmitted={() => userId && loadTickets(userId)} />
        </section>

        {/* Right Column: Ticket History */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-ink">Your support history</h2>
          {!tickets?.length ? (
            <p className="text-sm text-muted">No tickets yet. Send a request and it will appear here.</p>
          ) : (
            <ul className="divide-y divide-hairline rounded-2xl border border-hairline bg-white shadow-card">
              {tickets.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-3 px-4 py-4 transition-colors hover:bg-bg/60">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-ink">{t.category}</div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted leading-relaxed">{t.description}</p>
                    <div className="mt-2 text-caption text-muted font-mono-utility">
                      Raised {ukDateTime(t.created_at)}
                    </div>
                  </div>
                  <Badge tone={ticketTone[t.status] ?? 'muted'}>{t.status.replace(/_/g, ' ')}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      )}

      {/* Crisis resources — always visible, no account needed. */}
      <section className="space-y-3 pb-12">
        <h2 className="text-xs font-bold text-muted uppercase tracking-wider pl-0.5">Need urgent help?</h2>
        <CrisisCard />
      </section>
    </div>
  );
}
