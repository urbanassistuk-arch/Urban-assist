'use client';
// Two-pane messaging center. Desktop: list + chat pane. Mobile: list only.
// ponytail: no attach button (no attachment schema/storage) and no unread badges (no read_at column) — add schema first.

import * as React from 'react';
import { Button, ChatThreadSkeleton, EmptyState, LinkButton, toast } from '@urban-assist/ui';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { ArrowLeft, Phone } from 'lucide-react';
import { mergeMessages, shouldShowThreadSkeleton, type DisplayMessage } from '@urban-assist/domain/chat-thread';
import { isContactOpen } from '@urban-assist/domain/job-status';
import { CrisisCard } from '@/components/crisis-card';

type Conversation = {
  id: string;
  short_code: string;
  status: string;
  provider: { id: string; full_name: string | null; avatar_url: string | null };
  category: { name: string } | null;
  messages: DisplayMessage[];
};

/** Below `lg` the open thread is a full-screen takeover; at `lg`+ it is the right pane. */
const TAKEOVER_QUERY = '(max-width: 1023px)';

export function MessagesClient({
  conversations,
  userId,
  callNumber = null,
}: {
  conversations: Conversation[];
  userId: string;
  /** Twilio bridge number (E.164). Null hides every call affordance. */
  callNumber?: string | null;
}) {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState('');
  const [draft, setDraft] = React.useState('');
  const [pending, setPending] = React.useState(false);
  // Stays true once a sent message flags crisis language, until page unload.
  const [crisis, setCrisis] = React.useState(false);
  const [history, setHistory] = React.useState<Record<string, DisplayMessage[]>>(() =>
    Object.fromEntries(conversations.map((c) => [c.id, c.messages ?? []])),
  );
  const scrollRef = React.useRef<HTMLDivElement>(null);
  // The thread row that opened the takeover, so closing it returns focus there.
  const openerRef = React.useRef<HTMLElement | null>(null);
  const takeoverRef = React.useRef<HTMLDivElement>(null);

  const selected = conversations.find((c) => c.id === selectedId) ?? null;
  const contactOpen = selected ? isContactOpen(selected.status) : false;

  // Realtime: new messages for the open conversation (same pattern as booking-detail).
  React.useEffect(() => {
    if (!selectedId) return;
    const sb = supabase();
    const ch = sb
      .channel(`messages-${selectedId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `booking_id=eq.${selectedId}` },
        (p) =>
          setHistory((h) => {
            const cur = h[selectedId] ?? [];
            return { ...h, [selectedId]: mergeMessages(cur, [p.new as DisplayMessage]) };
          }),
      )
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [selectedId]);

  React.useEffect(() => {
    if (!selectedId) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    setPending(true);

    async function connectChat() {
      try {
        const response = await fetch('/api/firebase/token', { method: 'POST' });
        if (!response.ok) {
          setPending(false);
          return;
        }
        const payload = (await response.json()) as { token?: string };
        if (!payload.token) {
          setPending(false);
          return;
        }
        if (!active || !selectedId) return;
        const { subscribeToBookingChat } = await import(
          '@urban-assist/integrations/firebase/chat-client'
        );
        unsubscribe = await subscribeToBookingChat({
          bookingId: selectedId,
          customToken: payload.token,
          participant: 'customer_id',
          onMessages(incoming) {
            if (!active || !selectedId) return;
            setPending(false);
            setHistory((current) => ({
              ...current,
              [selectedId]: mergeMessages(current[selectedId] ?? [], incoming),
            }));
          },
        });
      } catch (error) {
        setPending(false);
        console.warn('[urban-assist] Firebase chat unavailable', error);
      }
    }

    void connectChat();
    return () => {
      active = false;
      setPending(false);
      unsubscribe?.();
    };
  }, [selectedId]);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [selectedId, history]);

  // ponytail: client filter, server search when volume
  const q = search.trim().toLowerCase();
  const filtered = q
    ? conversations.filter(
        (c) =>
          (c.provider.full_name ?? '').toLowerCase().includes(q) ||
          (c.category?.name ?? '').toLowerCase().includes(q),
      )
    : conversations;

  function open(id: string, opener?: HTMLElement | null) {
    openerRef.current = opener ?? null;
    setSelectedId(id);
  }

  const close = React.useCallback(() => {
    setSelectedId(null);
    const opener = openerRef.current;
    openerRef.current = null;
    // Return focus after the list has re-rendered.
    requestAnimationFrame(() => opener?.focus());
  }, []);

  // Mobile takeover: Escape closes it and focus lands inside it on open.
  React.useEffect(() => {
    if (!selectedId) return;
    if (!window.matchMedia(TAKEOVER_QUERY).matches) return;
    takeoverRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedId, close]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !selectedId) return;
    const body = draft;
    setDraft('');
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: selectedId, content: body }),
      });
      if (!res.ok) throw new Error('send_failed');
      const payload = (await res.json()) as { crisis?: boolean };
      if (payload.crisis === true) setCrisis(true);
    } catch {
      // Keep the draft so nothing typed is lost.
      setDraft(body);
      toast.error('Message not sent. Try again.');
    }
  }

  if (!conversations.length) {
    return (
      <div className="space-y-4 py-2">
        <h1 className="font-display text-2xl font-bold text-ink">Messages</h1>
        <EmptyState
          art="no-messages"
          title="No conversations yet"
          description="Once a provider is matched to your booking, you'll be able to chat with them here."
          // A chat only exists off the back of a booking, so bookings is the
          // real next step rather than a dead end.
          action={
            <LinkButton href="/bookings" size="sm">View bookings</LinkButton>
          }
        />
      </div>
    );
  }

  const msgs = selected ? history[selected.id] ?? [] : [];

  return (
    <div className="py-2 h-[calc(100dvh-8rem)] relative">
      <h1 className="mb-3 font-display text-2xl font-bold text-ink">Messages</h1>
      {/* Mobile view logic */}
      <div className="lg:hidden h-[calc(100%-2.75rem)] flex flex-col">
        {!selected ? (
          /* Mobile List View */
          <div className="flex flex-col h-full space-y-3">
            <input
              className="tap w-full rounded-xl border border-hairline bg-white px-3.5 py-2.5 text-base focus:border-ink focus:outline-none"
              aria-label="Search chats" placeholder="Search chats..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <ul className="flex-1 space-y-2 overflow-y-auto pb-6">
              {filtered.map((c) => {
                const last = (history[c.id] ?? [])[history[c.id]?.length - 1];
                return (
                  <li key={c.id}>
                    <button
                      onClick={(e) => open(c.id, e.currentTarget)}
                      className="tap flex w-full items-center gap-3 rounded-2xl border border-hairline bg-white p-4 text-left transition hover:bg-bg/25 shadow-sm"
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-hairline font-bold text-ink">
                        {c.provider.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.provider.avatar_url} width={96} height={96} decoding="async" alt="" className="h-full w-full object-cover" />
                        ) : (
                          (c.provider.full_name ?? '?').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-bold text-sm text-ink">{c.provider.full_name}</span>
                          {last && <span className="shrink-0 text-caption text-muted">{listStamp(last.created_at)}</span>}
                        </div>
                        <div className="text-caption font-semibold text-muted mt-0.5">{c.category?.name}</div>
                        <p className="truncate text-xs text-muted mt-1">{last?.content ?? 'Say hi to your provider'}</p>
                      </div>
                    </button>
                  </li>
                );
              })}
              {!filtered.length && (
                <li><EmptyState art="no-results" title="No matching conversations" description={`No chats match “${search}”.`} /></li>
              )}
            </ul>
          </div>
        ) : (
          /* Mobile Chat Full-Screen Takeover */
          <div
            ref={takeoverRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Chat with ${selected.provider.full_name ?? 'your provider'}`}
            tabIndex={-1}
            className="fixed inset-0 z-sheet flex flex-col bg-bg focus:outline-none"
          >
            {/* Mobile Header */}
            <div className="flex items-center justify-between border-b border-hairline bg-white px-4 py-3 shadow-sm">
              <button
                aria-label="Back to conversations"
                onClick={close}
                className="tap flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden /> Back
              </button>
              <div className="text-center min-w-0 flex-1 px-4">
                <h2 className="font-display text-sm font-bold text-ink truncate">{selected.provider.full_name}</h2>
                <p className="text-caption text-muted truncate">
                  {selected.category?.name} · #{selected.short_code}
                </p>
              </div>
              {/* Masked bridge number only, and only while the contact window is open. */}
              {contactOpen && callNumber ? (
                <a
                  href={`tel:${callNumber}`}
                  aria-label={`Call ${selected.provider.full_name ?? 'provider'}`}
                  className="tap grid place-items-center rounded-full bg-accent/10 text-accent-deep-hover hover:bg-accent/20"
                >
                  <Phone className="h-4 w-4" aria-hidden />
                </a>
              ) : (
                <div className="w-12" aria-hidden />
              )}
            </div>

            {/* Messages Timeline */}
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-xs">
              {shouldShowThreadSkeleton(pending, msgs) ? (
                <ChatThreadSkeleton className="h-full" />
              ) : (
                <>
                  {msgs.length === 0 && <p className="text-center text-muted py-8">No messages yet — say hi.</p>}
                  {msgs.map((m, i) => {
                    const label = dayLabel(m.created_at);
                    const showDivider = i === 0 || dayLabel(msgs[i - 1].created_at) !== label;
                    const mine = m.sender_id === userId;
                    return (
                      <React.Fragment key={m.id}>
                        {showDivider && <div className="py-2 text-center text-caption text-muted font-bold">{label}</div>}
                        <div
                          className={`flex max-w-[80%] flex-col rounded-2xl px-3.5 py-2.5 shadow-sm leading-relaxed ${
                            mine ? 'ml-auto bg-accent text-on-accent' : 'mr-auto bg-white text-ink border border-hairline'
                          }`}
                        >
                          <span>{m.content}</span>
                          <span className={`mt-1 self-end text-caption ${mine ? 'text-on-accent/80' : 'text-muted'}`}>
                            {hhmm(m.created_at)}
                          </span>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </>
              )}
            </div>

            {/* Mobile Footer Message Input */}
            {contactOpen ? (
              <>
                {crisis ? (
                  <div className="border-t border-hairline bg-white px-4 pt-3">
                    <CrisisCard />
                  </div>
                ) : null}
                <form onSubmit={send} className="border-t border-hairline bg-white/95 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur flex gap-2">
                <input
                  className="tap flex-1 rounded-xl border border-hairline bg-white px-3.5 py-2 text-base focus:border-ink focus:outline-none"
                  aria-label="Message"
                  placeholder="Type a message..."
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <Button type="submit" disabled={!draft.trim()}>
                  Send
                </Button>
                </form>
              </>
            ) : (
              <p className="border-t border-hairline bg-white/95 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] text-center text-xs text-muted">
                Chat closed — this booking has ended.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Desktop side-by-side view (lg+) */}
      <div className="hidden lg:grid lg:h-[calc(100%-2.75rem)] lg:grid-cols-[320px_1fr] lg:gap-4">
        {/* Left: conversation list */}
        <div className="flex min-h-0 flex-col space-y-3">
          <input
            className="tap w-full rounded-xl border border-hairline bg-white px-3 py-2 text-base focus:border-ink focus:outline-none"
            aria-label="Search chats" placeholder="Search chats..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {filtered.map((c) => {
              const last = (history[c.id] ?? [])[history[c.id]?.length - 1];
              const isSelected = c.id === selectedId;
              return (
                <li key={c.id}>
                  <button
                    onClick={(e) => open(c.id, e.currentTarget)}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`tap flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      isSelected ? 'bg-accent/10' : 'hover:bg-bg'
                    }`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-hairline font-medium text-ink">
                      {c.provider.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.provider.avatar_url} width={96} height={96} decoding="async" alt="" className="h-full w-full object-cover" />
                      ) : (
                        (c.provider.full_name ?? '?').charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{c.provider.full_name}</span>
                        {last && <span className="shrink-0 text-caption text-muted">{listStamp(last.created_at)}</span>}
                      </div>
                      <div className="text-caption text-muted">{c.category?.name}</div>
                      <p className="truncate text-sm text-muted">{last?.content ?? 'Say hi to your provider'}</p>
                    </div>
                  </button>
                </li>
              );
            })}
            {!filtered.length && (
              <li><EmptyState art="no-results" title="No matching conversations" description={`No chats match “${search}”.`} /></li>
            )}
          </ul>
        </div>

        {/* Right: chat pane */}
        <div className="flex min-h-0 flex-col rounded-2xl border border-hairline bg-white shadow-card">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center text-sm text-muted">Select a conversation</div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
                <div className="font-medium text-ink">
                  {selected.provider.full_name}{' '}
                  <span className="text-sm font-normal text-muted">
                    ({selected.category?.name} · #{selected.short_code})
                  </span>
                </div>
                {contactOpen && callNumber && (
                  <a
                    href={`tel:${callNumber}`}
                    className="tap flex items-center gap-1 text-sm font-medium text-accent-deep hover:underline"
                  >
                    <Phone className="h-4 w-4" aria-hidden /> Call
                  </a>
                )}
              </div>
              <div ref={scrollRef} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-4 py-3 text-sm bg-bg/5">
                {shouldShowThreadSkeleton(pending, msgs) ? (
                  <ChatThreadSkeleton className="h-full" />
                ) : (
                  <>
                    {msgs.length === 0 && <p className="text-muted">No messages yet — say hi to your provider.</p>}
                    {msgs.map((m, i) => {
                      const label = dayLabel(m.created_at);
                      const showDivider = i === 0 || dayLabel(msgs[i - 1].created_at) !== label;
                      const mine = m.sender_id === userId;
                      return (
                        <React.Fragment key={m.id}>
                          {showDivider && <div className="py-1.5 text-center text-caption text-muted">{label}</div>}
                          <div
                            className={`flex max-w-[75%] flex-col rounded-xl px-3 py-2 shadow-sm ${
                              mine ? 'ml-auto bg-accent text-on-accent' : 'mr-auto bg-white text-ink border border-hairline'
                            }`}
                          >
                            <span>{m.content}</span>
                            <span className={`mt-0.5 self-end text-caption ${mine ? 'text-on-accent/80' : 'text-muted'}`}>
                              {hhmm(m.created_at)}
                            </span>
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </>
                )}
              </div>
              {contactOpen ? (
                <>
                  {crisis ? (
                    <div className="border-t border-hairline bg-white px-3 pt-3">
                      <CrisisCard />
                    </div>
                  ) : null}
                  <form onSubmit={send} className="flex gap-2 border-t border-hairline p-3 bg-white">
                  <label htmlFor="desktop-message-input" className="sr-only">
                    Message
                  </label>
                  <input
                    id="desktop-message-input"
                    className="tap flex-1 rounded-xl border border-hairline bg-white px-3 py-2 text-base focus:border-ink focus:outline-none"
                    placeholder="Type your message..."
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  <Button type="submit" disabled={!draft.trim()}>
                    Send
                  </Button>
                  </form>
                </>
              ) : (
                <p className="border-t border-hairline bg-white p-3 text-xs text-muted">
                  Chat closed — this booking has ended.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function hhmm(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function listStamp(iso: string) {
  const d = new Date(iso);
  if (d.toDateString() === new Date().toDateString()) return hhmm(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
