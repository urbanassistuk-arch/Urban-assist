'use client';
import * as React from 'react';
import {
  Card,
  Badge,
  Button,
  Field,
  RatingInput,
  EmptyState,
  Input,
  ChatThreadSkeleton,
  AnimatedIcon,
} from '@urban-assist/ui';
import { pence, plausibleMiles, haversineKm } from '@urban-assist/lib';
import { parseCompletionReport } from '@urban-assist/utils';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import {
  Call02Icon,
  Message01Icon,
  Location01Icon,
  PlayIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Camera01Icon,
  StarIcon,
  ArrowUp01Icon,
  ArrowDown01Icon,
  ArrowRightDoubleIcon,
  Invoice01Icon,
} from '@hugeicons/core-free-icons';
import Link from 'next/link';
import { mergeMessages, shouldShowThreadSkeleton, type DisplayMessage } from '@urban-assist/domain/chat-thread';
import {
  canProviderCancel,
  bookingStatusLabel,
  bookingStatusTone,
  isContactOpen,
} from '@urban-assist/domain/job-status';
import { buzz, triggerHapticFeedback } from '../../../../lib/haptics';
import { DirectionsLink } from '../../../../components/directions-link';
import { CrisisCard } from '../../../../components/crisis-card';
import { compressFieldPhoto } from '../../../../lib/compress-image';
import { outbox, newEventId, OUTBOX_APPLIED, OUTBOX_CHANGED, OUTBOX_DEAD, OUTBOX_RETRY, isAtOrPastStatus, type OutboxMeta } from '../../../../lib/outbox';
import { bookingItemLabel } from '@urban-assist/domain/catalogue';
import { netFetch } from '../../../../lib/net';
import { useConnectivity } from '../../../../lib/connectivity';
import { keepConnected } from '../../../../lib/keep-connected';
import { enRouteTracker, notificationArea } from '../../../../lib/native/enroute-tracking';
import { captureNativeImage } from '../../../../lib/native/camera';
import {
  getBestPosition,
  arrivalConfidence,
  toEvidence,
  calculateArrivalThreshold,
  isNativePlatform,
  MAX_TRUSTED_ACCURACY_M,
  type LocationEvidence,
} from '../../../../lib/native/geolocation';

/** Columns the job screen re-reads after an outbox replay resolves. */
const BOOKING_SYNC_COLUMNS =
  'id, status, arrived_at, started_at, completed_at, cancelled_at, cancellation_reason, completion_report';

function isNetworkError(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (e instanceof TypeError) return true;
  // A client-side deadline says nothing about whether the write landed, so it
  // belongs with the network failures the outbox replays.
  if (typeof DOMException !== 'undefined' && e instanceof DOMException) {
    return e.name === 'TimeoutError' || e.name === 'AbortError';
  }
  return false;
}

/** Long enough for a photo over mobile data, short enough to fail over. */
const STATUS_TIMEOUT_MS = 15_000;
const COMPLETION_TIMEOUT_MS = 30_000;

/**
 * `AbortSignal.timeout` is not in every WebView the APK can run on. A missing
 * deadline degrades to "no deadline"; it must never turn the request into a
 * synchronous TypeError the caller mistakes for an offline device.
 */
function timeoutSignal(ms: number): AbortSignal | undefined {
  try {
    return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(ms)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A failure that says nothing about whether the write landed: keep the swipe and
 * let the replayer settle it with the same event id. A 5xx can follow a commit
 * (a post-commit fan-out died), so it must be retried, never dead-lettered.
 */
function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

/** Custom token for the Firestore listeners; null when it could not be fetched. */
async function firebaseToken(): Promise<string | null> {
  const res = await netFetch<{ token?: string }>('/api/firebase/token', {
    method: 'POST',
    idempotent: true,
    timeoutMs: 10_000,
  });
  return res.kind === 'ok' && res.data?.token ? res.data.token : null;
}

function targetOfMeta(meta: OutboxMeta): string {
  return meta.kind === 'complete' ? 'completed' : meta.status;
}

/** Plain-English reason for a dead-lettered update, shown on the job screen. */
function describeDeadError(error: string | null): string {
  switch (error) {
    case 'invalid_start_code':
      return "The customer's code was rejected. Ask them to read the current code again.";
    case 'start_code_expired':
      return 'The customer code expired. Ask support to issue a new one.';
    case 'start_code_already_used':
      return 'That code was already used for another update. Ask the customer for their current code.';
    case 'too_many_attempts':
      return 'Too many wrong code attempts. Try again in a few minutes.';
    case 'start_code_attempts_exhausted':
      return 'Too many wrong codes for this job. Contact support for a new code.';
    case 'invalid_status_transition':
      return 'The job had already moved on when this update reached us.';
    case 'forbidden':
      return 'You are no longer assigned to this job.';
    case 'client_event_scope_mismatch':
      return 'This update belongs to a different job and was not applied.';
    default:
      return error ? `The server rejected it (${error}).` : 'The server rejected this update.';
  }
}

const LIFECYCLE_STEPS = [
  'assigned',
  'on_the_way',
  'arrived',
  'in_progress',
  'completed',
] as const;

const STEP_LABELS: Record<(typeof LIFECYCLE_STEPS)[number], string> = {
  assigned: 'Assigned',
  on_the_way: 'En route',
  arrived: 'Arrived',
  in_progress: 'In progress',
  completed: 'Completed',
};

function JobTimeline({ status }: { status: string }) {
  if (status === 'cancelled') {
    return (
      <p className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-xs text-danger">
        This job was cancelled.
      </p>
    );
  }
  const idx = LIFECYCLE_STEPS.indexOf(status as (typeof LIFECYCLE_STEPS)[number]);
  const activeIdx = idx < 0 ? 0 : idx;
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label="Job progress">
      {LIFECYCLE_STEPS.map((step, i) => {
        const done = i <= activeIdx;
        return (
          <li key={step} className="flex flex-col items-center gap-1 text-center">
            <span
              className={`h-1.5 w-full rounded-full ${done ? 'bg-ink' : 'bg-hairline'}`}
              aria-hidden
            />
            <span className={`text-caption leading-tight ${done ? 'text-ink font-medium' : 'text-muted'}`}>
              {STEP_LABELS[step]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// SwipeToConfirm component for native-feeling mobile transitions
function SwipeToConfirm({
  onConfirm,
  label,
  disabled,
}: {
  onConfirm: () => void;
  label: string;
  disabled?: boolean;
}) {
  const [startX, setStartX] = React.useState(0);
  const [currentX, setCurrentX] = React.useState(0);
  const [isSwiped, setIsSwiped] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const confirm = () => {
    if (disabled || isSwiped) return;
    const maxSlide = containerRef.current ? containerRef.current.clientWidth - 56 : currentX;
    setCurrentX(maxSlide);
    setIsSwiped(true);
    onConfirm();
    buzz();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (disabled || isSwiped) return;
    setStartX(e.touches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (disabled || isSwiped || !containerRef.current) return;
    const diff = e.touches[0].clientX - startX;
    const maxSlide = containerRef.current.clientWidth - 56; // slider handle width is 48px + padding
    if (diff > 0) {
      setCurrentX(Math.min(diff, maxSlide));
    }
  };

  const handleTouchEnd = () => {
    if (disabled || isSwiped || !containerRef.current) return;
    const maxSlide = containerRef.current.clientWidth - 56;
    if (currentX >= maxSlide * 0.8) {
      confirm();
    } else {
      setCurrentX(0);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (disabled || isSwiped) return;
    setStartX(e.clientX);
    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!containerRef.current) return;
      const diff = moveEvent.clientX - e.clientX;
      const maxSlide = containerRef.current.clientWidth - 56;
      if (diff > 0) {
        setCurrentX(Math.min(diff, maxSlide));
      }
    };
    const onMouseUp = (upEvent: MouseEvent) => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      if (!containerRef.current) return;
      const maxSlide = containerRef.current.clientWidth - 56;
      const currentDiff = upEvent.clientX - e.clientX;
      if (currentDiff >= maxSlide * 0.8) {
        confirm();
      } else {
        setCurrentX(0);
      }
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  React.useEffect(() => {
    if (!disabled) {
      setIsSwiped(false);
      setCurrentX(0);
    }
  }, [disabled, label]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-14 bg-bg border border-hairline rounded-full flex items-center justify-center select-none overflow-hidden ${disabled ? 'opacity-50 pointer-events-none' : ''
        }`}
    >
      <button
        type="button"
        disabled={disabled || isSwiped}
        aria-label={`${label}. Press Enter or Space to confirm.`}
        className="absolute bottom-1 left-1 top-1 z-10 flex w-12 cursor-grab items-center justify-center rounded-full bg-ink text-bg motion-safe:transition-transform motion-safe:duration-75 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset disabled:cursor-default"
        style={{ transform: `translateX(${currentX}px)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            confirm();
          }
        }}
      >
        <AnimatedIcon icon={ArrowRightDoubleIcon} size={20} variant="slide-right" />
      </button>
      <span className="pointer-events-none pl-8 text-xs font-bold text-ink">
        {label}
      </span>
    </div>
  );
}

export function JobDetailClient({
  id,
  booking: initialBooking,
  payment: initialPayment,
  messages: initialMessages,
  reviewed: initiallyReviewed,
}: {
  id: string;
  booking: any;
  payment: any;
  messages: DisplayMessage[];
  reviewed: boolean;
}) {
  // Local: realtime UPDATEs and the status actions both mutate the booking, and
  // messages arrive over the channel.
  const [booking, setBooking] = React.useState<any>(initialBooking);
  const [payment, setPayment] = React.useState<any>(initialPayment);
  const [messages, setMessages] = React.useState<DisplayMessage[]>(initialMessages);
  const [pending, setPending] = React.useState(false);
  const [draft, setDraft] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [elapsed, setElapsed] = React.useState(0);
  const [drawerOpen, setDrawerOpen] = React.useState(true);

  // Completion states
  const [notes, setNotes] = React.useState('');
  const [file, setFile] = React.useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = React.useState<string | null>(null);
  const [completionPhotoUrl, setCompletionPhotoUrl] = React.useState<string | null>(null);

  // Review states
  const [rating, setRating] = React.useState(0);
  const [reviewComment, setReviewComment] = React.useState('');
  const [reviewed, setReviewed] = React.useState(initiallyReviewed);

  // OTP states
  const [enteredOtp, setEnteredOtp] = React.useState('');
  const [otpError, setOtpError] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  // Offline outbox (PR6). `pendingTargetRef` is the furthest status this device
  // has shown optimistically but not yet had confirmed. Server pushes that are
  // behind it are ignored, so a slow realtime row cannot snap the UI back from
  // "arrived" to "on the way" while the arrival is still queued.
  const pendingTargetRef = React.useRef<string | null>(null);
  const [dead, setDead] = React.useState<OutboxMeta[]>([]);
  // A completion photo still waiting in the outbox (sent after the report).
  const [photoQueued, setPhotoQueued] = React.useState(false);
  const [deadCode, setDeadCode] = React.useState('');
  const [online, setOnline] = React.useState(true);

  const applyServerBooking = React.useCallback((incoming: Record<string, any>) => {
    const target = pendingTargetRef.current;
    const stale =
      target !== null &&
      typeof incoming.status === 'string' &&
      !isAtOrPastStatus(incoming.status, target);
    if (target !== null && !stale) pendingTargetRef.current = null;
    setBooking((cur: any) => {
      if (stale) {
        // Keep our optimistic status; still take timestamps and other fields.
        const rest = { ...incoming };
        delete rest.status;
        return { ...cur, ...rest };
      }
      return { ...cur, ...incoming, ...(target !== null ? { queued: false } : {}) };
    });
  }, []);

  /**
   * Re-read the booking and re-assert local optimistic state. Returns the
   * server status (null when the read failed) so a caller can tell "already
   * ahead of the target" from "could not check".
   */
  const syncBooking = React.useCallback(async (): Promise<string | null> => {
    const { data } = await supabase()
      .from('bookings')
      .select(BOOKING_SYNC_COLUMNS)
      .eq('id', initialBooking.id)
      .maybeSingle();
    const remaining = await outbox.listForBooking(initialBooking.id);
    const target = remaining.length ? targetOfMeta(remaining[remaining.length - 1]) : null;
    pendingTargetRef.current = target;
    const serverCaughtUp =
      target === null ||
      (typeof data?.status === 'string' && isAtOrPastStatus(data.status, target));
    if (target !== null && !serverCaughtUp) {
      setBooking((cur: any) => ({ ...cur, ...(data ?? {}), status: target, queued: true }));
    } else {
      setBooking((cur: any) => ({ ...cur, ...(data ?? {}), queued: false }));
    }
    return typeof data?.status === 'string' ? data.status : null;
  }, [initialBooking.id]);

  React.useEffect(() => {
    let alive = true;
    void outbox.listForBooking(initialBooking.id).then((all) => {
      if (!alive) return;
      // A queued cash confirmation is a payment state, not a job status.
      if (all.some((meta) => meta.kind === 'cash')) {
        setPayment((cur: any) => ({ ...cur, status: 'succeeded', queued: true }));
      }
      // Cash and photo entries are not job-status transitions.
      const entries = all.filter((meta) => meta.kind !== 'cash' && meta.kind !== 'photo');
      if (entries.length === 0) return;
      const target = targetOfMeta(entries[entries.length - 1]);
      pendingTargetRef.current = target;
      setBooking((cur: any) => ({ ...cur, status: target, queued: true }));
    });

    const onResolved = (ev: Event) => {
      const detail = (ev as CustomEvent<{ booking_id?: string }>).detail;
      if (detail?.booking_id !== initialBooking.id) return;
      void syncBooking();
      void outbox.listForBooking(initialBooking.id).then((left) => {
        if (alive && !left.some((meta) => meta.kind === 'cash')) {
          setPayment((cur: any) => (cur?.queued ? { ...cur, queued: false } : cur));
        }
      });
    };
    window.addEventListener(OUTBOX_APPLIED, onResolved);
    window.addEventListener(OUTBOX_DEAD, onResolved);
    return () => {
      alive = false;
      window.removeEventListener(OUTBOX_APPLIED, onResolved);
      window.removeEventListener(OUTBOX_DEAD, onResolved);
    };
  }, [initialBooking.id, syncBooking]);

  // Dead letters for this job: a stopped chain the provider has to resolve.
  React.useEffect(() => {
    let alive = true;
    const refresh = () => {
      void outbox.listDead(initialBooking.id).then((rows) => {
        if (alive) setDead(rows);
      });
      void outbox.listForBooking(initialBooking.id).then((rows) => {
        if (alive) setPhotoQueued(rows.some((meta) => meta.kind === 'photo'));
      });
    };
    refresh();
    window.addEventListener(OUTBOX_CHANGED, refresh);
    return () => {
      alive = false;
      window.removeEventListener(OUTBOX_CHANGED, refresh);
    };
  }, [initialBooking.id]);

  // A code typed for one stopped update must never be re-used for another.
  React.useEffect(() => {
    setDeadCode('');
  }, [dead[0]?.id]);

  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const [cancelling, setCancelling] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState('');
  const [chatError, setChatError] = React.useState<string | null>(null);
  // Stays true once a sent message flags crisis language, until page unload.
  const [crisis, setCrisis] = React.useState(false);

  // Geolocation
  const [providerLoc, setProviderLoc] = React.useState<{ lat: number; lng: number } | null>(null);
  // Poor-GPS UX (P3): a short "checking location" state, the advisory warning
  // when an accurate fix disagrees with the address, and the last fix (reused
  // by the "I'm here" override so it still carries evidence).
  const [gpsChecking, setGpsChecking] = React.useState(false);
  const [arrivalWarning, setArrivalWarning] = React.useState<string | null>(null);
  const lastFixRef = React.useRef<Awaited<ReturnType<typeof getBestPosition>>>(null);
  const connectivity = useConnectivity();
  const [saveData, setSaveData] = React.useState(false);
  React.useEffect(() => {
    setSaveData(
      Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData),
    );
  }, []);

  React.useEffect(() => {
    let alive = true;
    void getBestPosition({ budgetMs: 15_000 }).then((fix) => {
      if (!alive || !fix) return;
      lastFixRef.current = fix;
      setProviderLoc({ lat: fix.lat, lng: fix.lng });
    });
    return () => {
      alive = false;
    };
  }, []);

  // booking, payment, messages and `reviewed` arrive from the server render —
  // see loadJobDetail() in lib/provider-data. The realtime channel below still
  // owns every update after that.

  // Realtime subscription
  const bookingId: string | undefined = booking?.id;
  React.useEffect(() => {
    if (!bookingId) return;
    const sb = supabase();
    let subscribed = false;
    let everSubscribed = false;
    const resync = async () => {
      await syncBooking();
      const { data } = await sb
        .from('payments')
        .select('status, cash_collected_at')
        .eq('booking_id', bookingId)
        .maybeSingle();
      // A queued local cash confirmation stays shown until the outbox clears it.
      if (data) setPayment((cur: any) => (cur?.queued ? cur : { ...cur, ...data }));
    };

    const ch = sb
      .channel(`job-${bookingId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${bookingId}` },
        (p) => {
          const next = p.new as any;
          if (!next || typeof next.status !== 'string') return;
          const target = pendingTargetRef.current;
          if (target && !isAtOrPastStatus(next.status, target)) {
            // Discard older incoming status from slow replication: retain local optimistic status and queued badge
            setBooking((cur: any) => ({ ...cur, ...next, status: cur.status, queued: true }));
            return;
          }
          // Server caught up or passed local target: clear target and mark unqueued
          pendingTargetRef.current = null;
          setBooking((cur: any) => ({ ...cur, ...next, queued: false }));
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `booking_id=eq.${bookingId}`,
        },
        (p) => setMessages((current) => mergeMessages(current, [p.new as DisplayMessage])),
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'payments',
          filter: `booking_id=eq.${bookingId}`,
        },
        (p) => setPayment((cur: any) => ({ ...cur, ...p.new })),
      )
      .subscribe((status) => {
        // Rows changed while the socket was down are never replayed: re-read
        // the booking (and payment) whenever the channel comes back.
        const wasSubscribed = subscribed;
        subscribed = status === 'SUBSCRIBED';
        if (subscribed && !wasSubscribed && everSubscribed) void resync();
        if (subscribed) everSubscribed = true;
      });


    return () => {
      sb.removeChannel(ch);
    };
    // Keyed on the id: re-subscribing on every booking state change dropped
    // events in the gap between removeChannel and the new subscribe.
  }, [bookingId, syncBooking]);

  React.useEffect(() => {
    let active = true;
    const stop = keepConnected('[urban-assist] Firebase status stream', async (drop) => {
      const token = await firebaseToken();
      if (!token || !active) return undefined;
      const { subscribeToBookingStatus } = await import(
        '@urban-assist/integrations/firebase/status-client'
      );
      return subscribeToBookingStatus({
        bookingId: id,
        customToken: token,
        participant: 'provider_id',
        onError: drop,
        onEvents(events) {
          const latest = events.at(-1);
          if (!latest || !active || typeof latest.status !== 'string') return;
          const target = pendingTargetRef.current;
          if (target && !isAtOrPastStatus(latest.status, target)) {
            setBooking((cur: any) => ({ ...(cur ?? {}), queued: true }));
            return;
          }
          pendingTargetRef.current = null;
          setBooking((current: Record<string, unknown> | null) => ({
            ...(current ?? {}),
            status: latest.status,
            queued: false,
          }));
        },
      });
    });
    return () => {
      active = false;
      stop();
    };
  }, [id]);

  React.useEffect(() => {
    let active = true;
    setPending(true);
    const stop = keepConnected('[urban-assist] Firebase chat', async (drop) => {
      const token = await firebaseToken();
      if (!token || !active) {
        setPending(false);
        return undefined;
      }
      const { subscribeToBookingChat } = await import(
        '@urban-assist/integrations/firebase/chat-client'
      );
      return subscribeToBookingChat({
        bookingId: id,
        customToken: token,
        participant: 'provider_id',
        onError: (error) => {
          setPending(false);
          drop(error);
        },
        onMessages(incoming) {
          if (!active) return;
          setPending(false);
          setMessages((current) => mergeMessages(current, incoming));
        },
      });
    });
    return () => {
      active = false;
      setPending(false);
      stop();
    };
  }, [id]);

  // En-route tracking (P3-2, APK only): a foreground service with an
  // "On the way to <area>" notification keeps the customer's map moving while
  // the provider navigates in another app. Started by the on_the_way status,
  // stopped by any other status. Deliberately NOT stopped on unmount: leaving
  // the job screen while driving must not stop tracking.
  const trackingPostcode: string | undefined = booking?.address?.postcode;
  React.useEffect(() => {
    if (!bookingId) return;
    const tracker = enRouteTracker();
    if (booking?.status === 'on_the_way') {
      void tracker.start(bookingId, notificationArea(trackingPostcode));
    } else if (tracker.trackingBookingId === bookingId) {
      void tracker.stop();
    }
  }, [bookingId, booking?.status, trackingPostcode]);

  // Timer for job in-progress state
  React.useEffect(() => {
    if (booking?.status !== 'in_progress' || !booking.started_at) return;
    const start = new Date(booking.started_at).getTime();
    const t = setInterval(() => {
      setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    }, 1000);
    return () => clearInterval(t);
  }, [booking?.status, booking?.started_at]);

  React.useEffect(() => {
    const report = parseCompletionReport(booking?.completion_report);
    if (!report?.storage_path) {
      setCompletionPhotoUrl(null);
      return;
    }
    let active = true;
    supabase()
      .storage.from('completion-photos')
      .createSignedUrl(report.storage_path, 3600)
      .then(({ data, error }) => {
        if (active) setCompletionPhotoUrl(error ? null : (data?.signedUrl ?? null));
      });
    return () => {
      active = false;
    };
  }, [booking?.completion_report]);

  /**
   * Queue a transition that this device could not confirm. The event id was
   * generated before the live request, so a replay of a write whose answer was
   * lost arrives as `{ duplicate: true }` instead of a second transition.
   */
  async function queueStatus(
    eventId: string,
    occurredAt: string,
    nextStatus: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled',
    startCode?: string,
    cancellationReason?: string,
    location?: LocationEvidence,
  ) {
    try {
      await outbox.enqueue({
        id: eventId,
        kind: 'status',
        booking_id: booking.id,
        status: nextStatus,
        start_code: startCode,
        cancellation_reason: cancellationReason,
        location,
        occurred_at: occurredAt,
        created_at: occurredAt,
      });
    } catch {
      setActionError(
        "Can't save this on this device. Reconnect and try again — the job was not updated.",
      );
      return;
    }

    pendingTargetRef.current = nextStatus;
    setBooking((cur: any) => ({ ...cur, status: nextStatus, queued: true }));
    setCancelling(false);
    setCancelReason('');
    setOtpError(null);
    if (nextStatus === 'arrived' || nextStatus === 'in_progress') {
      void triggerHapticFeedback('success');
    } else if (nextStatus === 'cancelled') {
      void triggerHapticFeedback('error');
    }
  }

  /** True when earlier updates for this booking are queued or stopped. */
  async function mustQueueBehind(): Promise<boolean> {
    try {
      // Photos never block the chain (see outbox replay), so they do not count.
      const blocking = (rows: OutboxMeta[]) => rows.some((meta) => meta.kind !== 'photo');
      if (blocking(await outbox.listForBooking(booking.id))) return true;
      return blocking(await outbox.listDead(booking.id));
    } catch {
      return false;
    }
  }

  async function updateStatus(
    nextStatus: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled',
    startCode?: string,
    cancellationReason?: string,
    clientEventId?: string,
    location?: LocationEvidence,
  ) {
    setBusy(true);
    setActionError(null);
    const eventId = clientEventId ?? newEventId();
    const occurredAt = new Date().toISOString();

    // FIFO per booking: with earlier updates still queued (or stopped), a live
    // request would race ahead of them and be rejected as an invalid
    // transition. Queue behind them and nudge the replayer instead.
    if (!clientEventId && (await mustQueueBehind())) {
      await queueStatus(eventId, occurredAt, nextStatus, startCode, cancellationReason, location);
      window.dispatchEvent(new CustomEvent(OUTBOX_RETRY));
      setBusy(false);
      return;
    }

    try {
      const res = await fetch(`/api/jobs/${id}/status`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        signal: timeoutSignal(STATUS_TIMEOUT_MS),
        body: JSON.stringify({
          status: nextStatus,
          start_code: startCode,
          cancellation_reason: cancellationReason ?? null,
          location,
          client_event_id: eventId,
          occurred_at: occurredAt,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const error = typeof body.error === 'string' ? body.error : 'status_update_failed';

        // 408 / 429 / 5xx leave the outcome genuinely unknown (a proxy can
        // time out after the transaction committed): queue the same id.
        // Exception: the start-code guess limiter. The provider is right here
        // and must see it, not have a wrong code queued for later.
        const codeThrottled =
          nextStatus === 'in_progress' && res.status === 429 && error === 'too_many_attempts';
        if (isRetryableStatus(res.status) && !codeThrottled) {
          await queueStatus(eventId, occurredAt, nextStatus, startCode, cancellationReason, location);
          return;
        }

        if (res.status === 400 && error === 'invalid_status_transition') {
          // The row may already be past the target — this device's earlier
          // attempt or another device got there first. Never show an error
          // for a transition that is already true.
          const serverStatus = await syncBooking();
          if (serverStatus && isAtOrPastStatus(serverStatus, nextStatus)) return;
          setActionError('That step is no longer available — the job has already moved on.');
          return;
        }

        if (nextStatus === 'in_progress') {
          setOtpError(
            error === 'too_many_attempts'
              ? 'Too many attempts. Try again later.'
              : error === 'start_code_attempts_exhausted'
                ? 'Too many wrong codes for this job. Contact support for a new code.'
                : error === 'invalid_start_code'
                  ? 'Incorrect verification code. Please ask the customer.'
                  : error === 'start_code_required'
                    ? 'Enter the 4-digit code from the customer.'
                    : 'Could not start the job. Check the code and try again.',
          );
        } else {
          setActionError(
            error === 'forbidden'
              ? 'You are not assigned to this job.'
              : error === 'cancellation_reason_required'
                ? 'Add a short reason (at least 3 characters).'
                : error,
          );
        }
        return;
      }

      const data = await res.json();
      applyServerBooking(data);
      setBooking((cur: any) => ({ ...cur, queued: false }));
      setCancelling(false);
      setCancelReason('');
      if (nextStatus === 'arrived' || nextStatus === 'in_progress') {
        void triggerHapticFeedback('success');
      } else if (nextStatus === 'cancelled') {
        void triggerHapticFeedback('error');
      }
    } catch (e: any) {
      if (isNetworkError(e)) {
        await queueStatus(eventId, occurredAt, nextStatus, startCode, cancellationReason, location);
      } else if (nextStatus === 'in_progress') {
        setOtpError('Could not start the job. Check the code and try again.');
      } else {
        setActionError(e?.message ?? 'Status update failed');
      }
    } finally {
      setBusy(false);
    }
  }

  /**
   * Cash in hand must never be lost to a dead signal: a confirmation that
   * cannot be sent (or whose answer is lost) is queued and replayed. The
   * server keeps the first confirmation, so a replay is harmless.
   */
  async function confirmCash() {
    setBusy(true);
    setActionError(null);
    const eventId = newEventId();
    const occurredAt = new Date().toISOString();
    const markCollected = (queued: boolean) =>
      setPayment((cur: any) => ({
        ...cur,
        status: 'succeeded',
        cash_collected_at: occurredAt,
        queued,
      }));
    const queueCash = async () => {
      try {
        await outbox.enqueue({
          id: eventId,
          kind: 'cash',
          booking_id: booking.id,
          occurred_at: occurredAt,
          created_at: occurredAt,
        });
        markCollected(true);
        window.dispatchEvent(new CustomEvent(OUTBOX_RETRY));
      } catch {
        setActionError(
          "Can't save this on this device. Reconnect and try again — cash was not recorded.",
        );
      }
    };

    try {
      // FIFO: a queued completion must land before the cash confirmation.
      if (await mustQueueBehind()) {
        await queueCash();
        return;
      }
      const res = await netFetch('/api/cash-confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: id, occurred_at: occurredAt, client_event_id: eventId }),
        idempotent: true,
        maxRetries: 1,
      });
      if (res.kind === 'ok') {
        markCollected(false);
      } else if (res.kind === 'offline' || res.kind === 'timeout' || (res.kind === 'server' && res.status >= 500)) {
        await queueCash();
      } else {
        setActionError(res.error || 'Failed to confirm cash collection');
      }
    } finally {
      setBusy(false);
    }
  }

  /** Queue a completion report that could not be confirmed (no photo: see queuePhoto). */
  async function queueCompletion(eventId: string, occurredAt: string, completionNotes: string) {
    try {
      await outbox.enqueue({
        id: eventId,
        kind: 'complete',
        booking_id: booking.id,
        notes: completionNotes,
        occurred_at: occurredAt,
        created_at: occurredAt,
      });
    } catch {
      setActionError(
        "Can't save this completion on this device. Reconnect and try again — the job is not marked complete.",
      );
      return;
    }

    pendingTargetRef.current = 'completed';
    setBooking((cur: any) => ({
      ...cur,
      status: 'completed',
      queued: true,
      completion_report: JSON.stringify({ notes: completionNotes, storage_path: null }),
    }));
    void triggerHapticFeedback('success');
  }

  /**
   * The proof-of-work photo always travels as its own outbox entry, queued
   * behind the completion (FIFO per booking). Online, the replayer sends it at
   * once; offline, it waits. Either way the job never waits on the photo.
   */
  async function queuePhoto(photo: File, occurredAt: string) {
    try {
      await outbox.enqueue({
        id: newEventId(),
        kind: 'photo',
        booking_id: booking.id,
        photo,
        photo_name: photo.name,
        occurred_at: occurredAt,
        created_at: occurredAt,
      });
      window.dispatchEvent(new CustomEvent(OUTBOX_RETRY));
    } catch {
      setActionError(
        "The job is complete, but the photo couldn't be saved on this device. Add it again when you're back online.",
      );
    }
  }

  async function uploadCompletion(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setBusy(true);
    setActionError(null);
    const eventId = newEventId();
    const occurredAt = new Date().toISOString();
    const completionNotes = notes.trim();
    let photo: File | undefined;

    try {
      const form = new FormData();
      form.set('notes', completionNotes);
      if (file) {
        setUploadProgress('Compressing photo…');
        photo = await compressFieldPhoto(file);
      }
      // FIFO per booking (see updateStatus): never jump queued updates.
      if (await mustQueueBehind()) {
        await queueCompletion(eventId, occurredAt, completionNotes);
        if (photo) await queuePhoto(photo, occurredAt);
        window.dispatchEvent(new CustomEvent(OUTBOX_RETRY));
        return;
      }
      // Same id before and after queueing: a replay of a lost answer is a
      // duplicate, and its deterministic storage path lands on the same object.
      form.set('client_event_id', eventId);
      form.set('occurred_at', occurredAt);

      setUploadProgress('Sending completion report…');
      const response = await fetch(`/api/jobs/${booking.id}/complete`, {
        method: 'POST',
        body: form,
        signal: timeoutSignal(COMPLETION_TIMEOUT_MS),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const error = typeof body.error === 'string' ? body.error : 'completion_failed';

        if (isRetryableStatus(response.status)) {
          await queueCompletion(eventId, occurredAt, completionNotes);
          if (photo) await queuePhoto(photo, occurredAt);
          return;
        }

        if (response.status === 400 && error === 'invalid_status_transition') {
          const serverStatus = await syncBooking();
          if (serverStatus === 'completed') {
            if (photo) await queuePhoto(photo, occurredAt);
            return;
          }
          setActionError('This job has already moved on and cannot be completed from here.');
          return;
        }

        setActionError(
          error === 'forbidden'
            ? 'You are no longer assigned to this job.'
            : error === 'invalid_completion_notes'
              ? 'Add a short note about the work you did.'
              : error === 'invalid_completion_photo'
                ? 'That photo is not supported. Use a JPEG, PNG or WebP under 10 MB.'
                : error,
        );
        return;
      }

      const completed = await response.json();
      // Merge, never replace: the response is the booking row, and replacing
      // would drop the joined category/customer/address the screen renders.
      pendingTargetRef.current = null;
      applyServerBooking(completed);
      setBooking((cur: any) => ({ ...cur, queued: false }));
      void triggerHapticFeedback('success');
      if (photo) await queuePhoto(photo, occurredAt);
    } catch (err: any) {
      if (isNetworkError(err)) {
        await queueCompletion(eventId, occurredAt, completionNotes);
        if (photo) await queuePhoto(photo, occurredAt);
      } else {
        setActionError(err?.message ?? 'Completion failed');
      }
    } finally {
      setUploadProgress(null);
      setBusy(false);
    }
  }

  /**
   * Move the first stopped update back into the queue. For a rejected start
   * code the provider re-enters the code; everything behind it unblocks only
   * once this one succeeds.
   */
  async function retryDead() {
    const head = dead[0];
    if (!head) return;
    setBusy(true);
    setActionError(null);
    try {
      const moved = await outbox.requeueDead(
        head.id,
        head.status === 'in_progress' ? { start_code: deadCode } : {},
      );
      if (!moved) {
        setActionError('That saved update is no longer on this device. Refresh the job.');
        return;
      }
      const target = targetOfMeta(head);
      pendingTargetRef.current = target;
      setBooking((cur: any) => ({ ...cur, status: target, queued: true }));
      setDeadCode('');
    } catch {
      setActionError("Couldn't re-queue that update. Try again.");
    } finally {
      setBusy(false);
    }
  }

  /** Explicit discard: the provider accepts that the update will never land. */
  async function dismissDead() {
    const head = dead[0];
    if (!head) return;
    setBusy(true);
    setActionError(null);
    try {
      await outbox.dismissDead(head.id);
      setDeadCode('');
      // The optimistic status was never confirmed: show what the server has.
      await syncBooking();
    } catch {
      setActionError("Couldn't discard that update. Try again.");
    } finally {
      setBusy(false);
    }
  }

  /** Swipe to start the route: tag it with the best fix we can get quickly. */
  async function startRoute() {
    setBusy(true);
    setGpsChecking(true);
    const fix = await getBestPosition({ budgetMs: 6_000 });
    setGpsChecking(false);
    if (fix) setProviderLoc({ lat: fix.lat, lng: fix.lng });
    await updateStatus('on_the_way', undefined, undefined, undefined, toEvidence(fix, !fix ? 'none' : fix.accuracy <= MAX_TRUSTED_ACCURACY_M ? 'high' : 'low'));
  }

  /**
   * "I'm here" override: always available, never blocked by GPS. Recorded as
   * 'manual' with whatever fix exists, so ops can see it.
   */
  async function manualArrival() {
    setActionError(null);
    setArrivalWarning(null);
    buzz(10);
    await updateStatus('arrived', undefined, undefined, undefined, toEvidence(lastFixRef.current, 'manual'));
  }

  /**
   * Doorstep arrival. GPS is evidence, never a gate (P3):
   *  - accurate fix inside the radius      -> arrive, confidence 'high'
   *  - poor fix / no fix / no address pin  -> arrive, confidence 'low'/'none'
   *  - accurate fix clearly elsewhere      -> warn; "I'm here" arrives as 'manual'
   */
  async function handleDoorstepArrival() {
    setBusy(true);
    setActionError(null);
    setArrivalWarning(null);
    setGpsChecking(true);
    const fix = await getBestPosition({ budgetMs: 8_000 });
    setGpsChecking(false);
    lastFixRef.current = fix;
    if (fix) setProviderLoc({ lat: fix.lat, lng: fix.lng });

    const lat = booking?.address?.lat;
    const lng = booking?.address?.lng;
    const doorstep = lat != null && lng != null ? { lat, lng } : null;
    const check = arrivalConfidence(fix, doorstep);

    // Advisory warning is APK-only (as before); the web marks arrived directly.
    if (check.outside && isNativePlatform() && fix) {
      setBusy(false);
      buzz(150);
      setArrivalWarning(
        `Your GPS puts you about ${Math.round(check.distance ?? 0)}m from the customer's address (doorstep is within ${Math.round(calculateArrivalThreshold(fix.accuracy))}m). If you are here, tap "I'm here".`,
      );
      return;
    }

    buzz(10);
    await updateStatus('arrived', undefined, undefined, undefined, toEvidence(fix, check.confidence));
  }

  async function handleCaptureProofPhoto() {
    try {
      const captured = await captureNativeImage({
        source: 'camera',
        allowGalleryForProofOfWork: false,
        maxEdge: 1600,
        quality: 80,
        prefix: `pow_${booking.id}_`,
      });
      if (captured) {
        setFile(captured);
      }
    } catch (err: any) {
      setActionError(err.message || 'Camera capture failed');
    }
  }

  async function submitCustomerReview() {
    setBusy(true);
    setActionError(null);
    try {
      // One review per booking server-side, so a retry is safe and a
      // "review_already_submitted" after a lost response means it landed.
      const res = await netFetch('/api/reviews', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ booking_id: id, rating, comment: reviewComment || null }),
        idempotent: true,
        maxRetries: 2,
      });
      if (res.kind === 'ok' || (res.kind !== 'offline' && res.kind !== 'timeout' && res.error === 'review_already_submitted')) {
        setReviewed(true);
      } else if (res.kind === 'offline' || res.kind === 'timeout') {
        setActionError("Couldn't send your review — check your signal and try again.");
      } else {
        setActionError('Could not submit review');
      }
    } finally {
      setBusy(false);
    }
  }

  async function sendChatMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const body = draft;
    setDraft('');
    setChatError(null);
    // ponytail: not queued and not retried — a blind retry could post the
    // message twice (no server dedupe). A deadline stops the send hanging on a
    // dead link; the draft is restored so nothing typed is lost.
    // Show it at once rather than waiting for the realtime echo; replaced by the saved
    // row (same id as the realtime copy) or removed if the send fails.
    const tempId = `pending-${Date.now()}`;
    setMessages((current) =>
      mergeMessages(current, [
        { id: tempId, booking_id: id, sender_id: booking?.provider_id, content: body, created_at: new Date().toISOString() },
      ]),
    );
    const dropTemp = (saved?: DisplayMessage) =>
      setMessages((current) => mergeMessages(current.filter((m) => m.id !== tempId), saved ? [saved] : []));
    const res = await netFetch<Partial<DisplayMessage> & { crisis?: boolean }>('/api/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ booking_id: id, content: body }),
      timeoutMs: 15_000,
    });
    if (res.kind !== 'ok') {
      dropTemp();
      setDraft(body);
      setChatError(
        res.kind === 'offline' || res.kind === 'timeout'
          ? 'No signal — message not sent. It is still in the box; send again when you are back online.'
          : 'Message failed to send. Try again.',
      );
      return;
    }
    dropTemp(res.data?.id ? (res.data as DisplayMessage) : undefined);
    if (res.data?.crisis === true) setCrisis(true);
  }


  const formatTimer = (s: number) => {
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const completionReport = parseCompletionReport(booking?.completion_report);

  // Directions routing embed map URL
  const jobLat = booking?.address?.lat;
  const jobLng = booking?.address?.lng;
  // A route only when the provider's fix is plausibly near the job. A stale or wrong
  // pin (another country) made Google centre the map on the midpoint of nowhere.
  const routable =
    providerLoc && jobLat && jobLng
      ? plausibleMiles(haversineKm(providerLoc.lat, providerLoc.lng, jobLat, jobLng)) != null
      : false;
  const mapUrl =
    providerLoc && routable
      ? `https://www.google.com/maps/embed/v1/directions?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}&origin=${providerLoc.lat},${providerLoc.lng}&destination=${jobLat},${jobLng}&zoom=12`
      : jobLat && jobLng
        ? `https://www.google.com/maps/embed/v1/place?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}&q=${jobLat},${jobLng}&zoom=14`
        : null;
  // An embedded Google map is a few hundred KB of tiles that cannot load with
  // no signal (and burns data on a weak one). Offline, weak or data-saver: show
  // the address and hand off to the native maps app, which has offline maps.
  const showMap = Boolean(mapUrl) && connectivity.isOnline && !saveData;

  return (
    <div className="flex h-[calc(100dvh-5rem)] flex-col overflow-hidden lg:h-[calc(100dvh-4rem)] lg:flex-row">
      {/* LEFT PANEL / TOP VIEW: Live Routing Map */}
        <div className="flex-1 min-h-[25vh] lg:min-h-0 relative border-r border-hairline skeleton-shimmer">
          {showMap && mapUrl ? (
            <iframe
              title="Route to the job address"
              src={mapUrl}
              className="w-full h-full border-none"
              loading="lazy"
              allowFullScreen
            />
          ) : jobLat && jobLng ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg p-6 text-center">
              <AnimatedIcon icon={Location01Icon} size={36} variant="bounce" className="text-muted" />
              <p className="text-sm font-semibold text-ink">
                {[booking?.address?.line1, booking?.address?.postcode].filter(Boolean).join(', ') || 'Job address'}
              </p>
              <p className="text-xs text-muted">
                {connectivity.isOnline ? 'Map hidden to save data.' : 'Map needs signal — your maps app works offline.'}
              </p>
              <DirectionsLink lat={jobLat} lng={jobLng}>Open in Maps</DirectionsLink>
            </div>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-bg p-6 text-center text-muted">
              <AnimatedIcon icon={Location01Icon} size={36} variant="bounce" className="text-muted mb-2 motion-safe:animate-pulse" />
              <p className="text-sm font-semibold text-ink">Routing Map Unavailable</p>
              <p className="text-xs mt-1">Please enable location services or complete setup.</p>
            </div>
          )}
        </div>

        {/* RIGHT PANEL / DRAWER: Customer details & execution control */}
        <div
        className={`w-full lg:w-96 shrink-0 bg-white flex flex-col transition-all duration-300 z-20 ${
          // lg:max-h-none: the 72% cap is for the mobile drawer only. Without it the desktop
          // side panel stopped at 72% of the column and its lower cards were cut off.
          drawerOpen ? 'h-[62vh] max-h-[72%] lg:h-full lg:max-h-none' : 'h-16 lg:h-full'
        }`}
      >
        {/* Toggle bar for mobile drawer */}
        {/* A real button: this was a <div onClick>, so keyboard and screen-reader
            users had no way to open the job details at all. */}
        <button
          type="button"
          onClick={() => setDrawerOpen(!drawerOpen)}
          aria-expanded={drawerOpen}
          className="tap lg:hidden flex w-full items-center justify-between border-b border-hairline bg-bg/20 px-4 py-3 text-left"
        >
          {/* No aria-label: it replaced the visible status/short code in the accessible
              name (axe label-content-name-mismatch, WCAG 2.5.3), so voice-control users
              saying what they see could not activate it. The hint rides along as sr-only
              text instead; aria-expanded still announces open/closed. */}
          <span className="sr-only">{drawerOpen ? 'Hide' : 'Show'} job details: </span>
          <span className="flex items-center gap-2">
            <Badge tone={bookingStatusTone(booking.status)}>
              {bookingStatusLabel(booking.status)}
            </Badge>
            {booking.queued && <Badge tone="warning">Queued — sends when online</Badge>}
            <span className="font-mono-utility text-xs text-muted">#{booking.short_code}</span>
          </span>
          {drawerOpen ? (
            <AnimatedIcon icon={ArrowDown01Icon} size={18} strokeWidth={2.25} variant="bounce" className="text-ink" />
          ) : (
            <AnimatedIcon icon={ArrowUp01Icon} size={18} strokeWidth={2.25} variant="bounce" className="text-ink" />
          )}
        </button>

        {/* Content list */}
        <div
          className={`flex-1 overflow-y-auto p-5 pb-[max(2rem,env(safe-area-inset-bottom)+1.25rem)] space-y-5 ${!drawerOpen ? 'hidden lg:block' : ''}`}
        >
          {/* Header */}
          <div className="hidden lg:flex justify-between items-start">
            <div>
              <h1 className="font-display text-2xl font-bold text-ink">{booking.category?.name}</h1>
              {booking.items?.length ? (
                <p className="mt-1 text-sm text-ink">
                  {booking.items.map(bookingItemLabel).join(' + ')}
                </p>
              ) : null}
              <p className="font-mono-utility text-xs text-muted">#{booking.short_code}</p>
            </div>
            <Badge tone={bookingStatusTone(booking.status)}>
              {bookingStatusLabel(booking.status)}
            </Badge>
            {booking.queued && <Badge tone="warning">Queued — sends when online</Badge>}
          </div>

          <JobTimeline status={booking.status} />

          {actionError && (
            <p
              role="alert"
              className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-xs font-medium text-danger"
            >
              {actionError}
            </p>
          )}

          {/* A stopped update outranks everything else on this screen: later
              events for this job are held until it is resolved or discarded. */}
          {dead.length > 0 && (
            <Card className="space-y-3 border border-danger/20 bg-danger/5 p-4">
              <div>
                <p className="font-mono-utility text-xs uppercase text-danger">
                  Saved update needs attention
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink">
                  {describeDeadError(dead[0].last_error)}
                </p>
                {dead.length > 1 && (
                  <p className="mt-1 text-caption text-muted">
                    {dead.length - 1} later {dead.length - 1 === 1 ? 'update is' : 'updates are'}{' '}
                    held behind it.
                  </p>
                )}
              </div>

              {dead[0].status === 'in_progress' && (
                <Field label="Customer's 4-digit code">
                  <Input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="e.g. 1234"
                    value={deadCode}
                    onChange={(e) => setDeadCode(e.target.value.replace(/\D/g, ''))}
                    className="text-center font-display text-lg tracking-widest"
                  />
                </Field>
              )}

              <div className="flex gap-2">
                <Button
                  type="button"
                  className="flex-1"
                  disabled={
                    busy || (dead[0].status === 'in_progress' && deadCode.length !== 4)
                  }
                  onClick={() => void retryDead()}
                >
                  Try again
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  disabled={busy}
                  onClick={() => void dismissDead()}
                >
                  Discard
                </Button>
              </div>
            </Card>
          )}

          {/* Customer info card */}
          <Card className="p-4 border border-hairline space-y-3">
            <div className="flex justify-between items-center">
              <div>
                <p className="text-xs text-muted uppercase font-mono-utility">Customer</p>
                <h3 className="font-bold text-ink text-sm sm:text-base mt-0.5">
                  {booking.customer?.full_name}
                </h3>
              </div>
              <div className="flex gap-2">
                {booking.address?.lat != null && booking.address?.lng != null && (
                  <DirectionsLink
                    lat={booking.address.lat}
                    lng={booking.address.lng}
                    size="sm"
                    variant="outline"
                  >
                    Directions
                  </DirectionsLink>
                )}
                {isContactOpen(booking.status) && process.env.NEXT_PUBLIC_CALL_BRIDGE_NUMBER && (
                  <a
                    href={`tel:${process.env.NEXT_PUBLIC_CALL_BRIDGE_NUMBER}`}
                    aria-label="Call customer"
                    className="tap p-2 border border-hairline rounded-xl hover:bg-bg transition text-ink"
                  >
                    <AnimatedIcon icon={Call02Icon} size={16} variant="wiggle" />
                  </a>
                )}
              </div>
            </div>
            <div>
              <p className="text-xs text-muted uppercase font-mono-utility">Location</p>
              <p className="text-xs text-ink mt-0.5 leading-relaxed">
                {[
                  booking.address?.line1,
                  booking.address?.line2,
                  booking.address?.city,
                  booking.address?.postcode,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </div>
          </Card>

          {/* Action states (Transitions) */}
          {booking.status !== 'completed' && booking.status !== 'cancelled' && (
            <div className="space-y-4">
              {booking.status === 'in_progress' && (
                <div className="flex flex-col items-center justify-center py-4 bg-accent/5 rounded-2xl border border-accent/15">
                  <span className="font-mono-utility text-caption text-muted flex items-center gap-1">
                    <AnimatedIcon icon={Clock01Icon} size={12} variant="pulse" className="text-accent animate-pulse" /> In Progress Timer
                  </span>
                  <span className="font-display text-2xl font-bold mt-1 text-ink">
                    {formatTimer(elapsed)}
                  </span>
                </div>
              )}

              {/* Swipe to Transition Sliders */}
              {booking.status === 'assigned' && (
                <SwipeToConfirm
                  disabled={busy}
                  label={gpsChecking ? 'Checking location…' : busy ? 'Starting route…' : 'Swipe to start route'}
                  onConfirm={startRoute}
                />
              )}

              {booking.status === 'on_the_way' && (
                <div className="space-y-2">
                  <SwipeToConfirm
                    disabled={busy}
                    label={gpsChecking ? 'Checking location…' : busy ? 'Arriving…' : 'Swipe to mark arrived'}
                    onConfirm={handleDoorstepArrival}
                  />
                  {arrivalWarning && (
                    <p role="alert" className="text-xs text-amber-deeper text-center">
                      {arrivalWarning}
                    </p>
                  )}
                  {/* Always visible: no signal, GPS off or a fix bouncing off
                      buildings must never stop a provider marking arrival. */}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void manualArrival()}
                    className="tap text-xs text-muted hover:text-ink underline text-center w-full py-1"
                  >
                    I&rsquo;m here — GPS not working?
                  </button>
                </div>
              )}

              {booking.status === 'arrived' && (
                <Card className="p-4 border border-hairline bg-bg/10 rounded-2xl space-y-3">
                  {/* The error goes THROUGH Field, not beside it: Field already
                      wires aria-invalid on the control and aria-describedby to
                      the message it renders. Rendered as a sibling, the input
                      stayed valid and unlabelled to assistive tech. */}
                  <Field label="Enter 4-Digit Customer Verification Code" error={otpError ?? undefined}>
                    <Input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="e.g. 1234"
                      value={enteredOtp}
                      onChange={(e) => {
                        setEnteredOtp(e.target.value.replace(/\D/g, ''));
                        setOtpError(null);
                      }}
                      className="text-center font-display text-lg tracking-widest"
                    />
                  </Field>
                  {!online && (
                    <p className="text-caption text-muted">
                      Code will be checked when you&rsquo;re back online.
                    </p>
                  )}
                  <Button
                    size="block"
                    disabled={busy || enteredOtp.length !== 4}
                    onClick={() => {
                      void updateStatus('in_progress', enteredOtp);
                    }}
                  >
                    <AnimatedIcon icon={PlayIcon} size={16} variant="pop" className="mr-1.5" /> Verify and Start Job
                  </Button>
                </Card>
              )}

              {/* Completion uploader */}
              {booking.status === 'in_progress' && (
                <form
                  onSubmit={uploadCompletion}
                  className="space-y-3 border-t border-hairline pt-3 mt-2"
                >
                  <Field label="Job completion notes">
                    <textarea
                      rows={2}
                      className="w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm focus:border-ink focus:outline-none"
                      placeholder="Summarize the work done..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Completion photo (optional)">
                    <div className="flex items-center gap-2">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                        className="hidden"
                        id="completion-file"
                      />
                      <label
                        htmlFor="completion-file"
                        onClick={(e) => {
                          // APK: live camera shutter instead of the WebView file chooser.
                          if (!isNativePlatform()) return;
                          e.preventDefault();
                          void handleCaptureProofPhoto();
                        }}
                        className="tap cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-white px-4 py-2 text-xs font-medium hover:bg-bg transition"
                      >
                        <AnimatedIcon icon={Camera01Icon} size={16} variant="pop" className="text-muted" />{' '}
                        {file ? 'Change Photo' : 'Add Photo'}
                      </label>
                      {file && (
                        <span className="text-xs text-muted truncate max-w-[120px]">
                          {file.name}
                        </span>
                      )}
                    </div>
                  </Field>
                  {uploadProgress && <p className="text-xs text-accent-deep">{uploadProgress}</p>}
                  <Button size="block" type="submit" disabled={busy}>
                    <AnimatedIcon icon={CheckmarkCircle02Icon} size={16} variant="bounce" className="mr-1.5" /> Complete and Submit Job
                  </Button>
                </form>
              )}

              {canProviderCancel(booking.status) && (
                <div className="border-t border-hairline pt-3 space-y-2">
                  {!cancelling ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelling(true);
                        setActionError(null);
                      }}
                      className="tap text-xs font-medium text-danger hover:underline"
                      disabled={busy}
                    >
                      Can&apos;t make this job?
                    </button>
                  ) : (
                    <Card className="p-3 border border-danger/20 bg-danger/5 space-y-2">
                      <Field label="Why are you cancelling?">
                        <Input
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value.slice(0, 200))}
                          placeholder="e.g. vehicle issue, emergency"
                          maxLength={200}
                        />
                      </Field>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="flex-1"
                          disabled={busy}
                          onClick={() => {
                            setCancelling(false);
                            setCancelReason('');
                          }}
                        >
                          Keep job
                        </Button>
                        <Button
                          type="button"
                          className="flex-1"
                          disabled={busy || cancelReason.trim().length < 3}
                          onClick={() =>
                            void updateStatus('cancelled', undefined, cancelReason.trim())
                          }
                        >
                          Confirm cancel
                        </Button>
                      </div>
                    </Card>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Payment & ledger summary */}
          <Card className="p-4 border border-hairline space-y-2">
            <div className="text-xs font-mono-utility text-muted">Payment Details</div>
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Customer Pays:</span>
              <span className="font-display text-base font-bold">{pence(booking.total_pence)}</span>
            </div>
            <div className="text-xs text-ink">
              Method:{' '}
              {booking.payment_method === 'card' ? 'Pay now (card)' : 'Pay after service (cash)'} ·{' '}
              <span
                className={
                  payment?.status === 'succeeded' ? 'text-success-deep font-semibold' : 'text-accent-deep'
                }
              >
                {(payment?.status ?? 'pending').toUpperCase()}
              </span>
              {payment?.queued && (
                <Badge tone="warning" className="ml-2">
                  Saved — sends when online
                </Badge>
              )}
            </div>
            {booking.payment_method === 'cash' &&
              booking.status === 'completed' &&
              payment?.status !== 'succeeded' && (
                <Button onClick={confirmCash} disabled={busy} className="w-full mt-2">
                  Confirm cash collected
                </Button>
              )}
            {booking.payment_method === 'card' &&
              booking.status === 'completed' &&
              payment?.status !== 'succeeded' && (
                <p className="text-caption text-ink mt-2">
                  Card payment still pending — customer may need to finish checkout. You can still
                  open the job statement.
                </p>
              )}
          </Card>

          {/* Completion details if finished */}
          {booking.status === 'completed' && (
            <Link href={`/jobs/${booking.id}/invoice`} className="tap block">
              <Card className="p-4 border border-hairline flex items-center justify-between hover:border-ink transition">
                <div>
                  <div className="text-sm font-semibold text-ink">Job statement</div>
                  <p className="text-xs text-muted">Price breakdown, commission and take-home.</p>
                </div>
                <AnimatedIcon icon={Invoice01Icon} size={20} variant="slide-up" className="text-muted" />
              </Card>
            </Link>
          )}

          {booking.status === 'completed' && completionReport && (
            <Card className="p-4 border border-hairline space-y-3">
              <div className="text-xs font-mono-utility text-muted">Completion Report</div>
              <p className="text-xs text-ink leading-relaxed">
                {completionReport.notes}
              </p>
              {photoQueued && (
                <Badge tone="warning">Photo saved — uploads when you have signal</Badge>
              )}
              {completionReport.storage_path && completionPhotoUrl && (
                <div className="mt-2 rounded-xl overflow-hidden border border-hairline">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={completionPhotoUrl ?? ''}
                    alt="Job completion visual"
                    className="w-full object-cover"
                  />
                </div>
              )}
            </Card>
          )}

          {/* Realtime messages chat */}
          <Card className="p-4 border border-hairline space-y-3">
            <div className="text-xs font-mono-utility text-muted flex items-center gap-1">
              <AnimatedIcon icon={Message01Icon} size={14} variant="pulse" className="text-muted" /> Chat with Customer
            </div>
            {shouldShowThreadSkeleton(pending, messages) ? (
              <div className="max-h-48 overflow-y-auto bg-bg/30 p-2 rounded-xl border border-hairline">
                <ChatThreadSkeleton messages={3} />
              </div>
            ) : (
              <ul className="max-h-48 space-y-1.5 overflow-y-auto text-xs bg-bg/30 p-2 rounded-xl border border-hairline">
                {messages.length === 0 && (
                  <li className="text-muted text-center py-4 text-xs">
                    No messages. Send a message to start communicating.
                  </li>
                )}
                {messages.map((m) => {
                  const isSelf = m.sender_id === booking.provider_id;
                  return (
                    <li
                      key={m.id}
                      className={`flex flex-col max-w-[80%] rounded-xl px-3 py-1.5 ${isSelf ? 'bg-ink text-bg ml-auto' : 'bg-bg text-ink mr-auto'
                        }`}
                    >
                      <span>{m.content}</span>
                      <span className="text-caption text-muted self-end mt-0.5">
                        {/* London time: these rows are server-rendered too, so a device
                            timezone here is a hydration mismatch. */}
                        {new Date(m.created_at).toLocaleTimeString('en-GB', {
                          hour: '2-digit',
                          minute: '2-digit',
                          timeZone: 'Europe/London',
                        })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {!isContactOpen(booking.status) && (
              <p className="rounded-xl bg-bg px-3 py-2 text-xs text-muted">
                Chat and calls close once the job ends. Questions about this job go to
                support.
              </p>
            )}
            {isContactOpen(booking.status) && (
              <>
                {crisis ? <CrisisCard /> : null}
                <form onSubmit={sendChatMessage} className="flex gap-2">
                  <input
                    className="tap flex-1 rounded-xl border border-hairline bg-white px-3 py-2.5 text-sm focus:border-ink focus:outline-none"
                    placeholder="Message customer..."
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  <Button type="submit" disabled={!draft.trim()} className="px-3">
                    Send
                  </Button>
                </form>
              </>
            )}
            {chatError && <p className="text-xs text-danger">{chatError}</p>}
          </Card>

          {/* Rating customer review */}
          {booking.status === 'completed' && !reviewed && (
            <Card className="p-4 border border-hairline space-y-3">
              <div className="text-xs font-mono-utility text-muted flex items-center gap-1">
                <AnimatedIcon icon={StarIcon} size={14} variant="bounce" className="text-accent" /> Rate Customer
              </div>
              <RatingInput value={rating} onChange={setRating} />
              <Field label="Comment (optional)">
                <textarea
                  rows={2}
                  className="w-full rounded-xl border border-hairline bg-white px-3 py-2 text-xs focus:border-ink focus:outline-none"
                  placeholder="Describe your experience working with this customer..."
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                />
              </Field>
              <Button onClick={submitCustomerReview} disabled={rating === 0 || busy} size="block">
                Submit Rating
              </Button>
            </Card>
          )}

          {booking.status === 'completed' && reviewed && (
            <EmptyState
              title="Customer reviewed"
              description="You have submitted your rating for this customer."
            />
          )}
        </div>
      </div>
    </div>
  );
}
