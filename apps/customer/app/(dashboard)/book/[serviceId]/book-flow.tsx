'use client';
import * as React from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Button,
  Card,
  Field,
  Input,
  Textarea,
  Badge,
  BottomSheet,
  PriceSummary,
  Skeleton,
  toast,
} from '@urban-assist/ui';
import { pence, quote } from '@urban-assist/lib';
import {
  CANCELLATION_POLICY,
  formatDuration,
  londonWallTimeToUtc,
  userFacingError,
} from '@urban-assist/utils';
import { priceBreakdown, walletToApply } from '@urban-assist/domain/pricing';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { CreditCard, Banknote, MapPin, Plus, CheckCircle2, ChevronLeft, ChevronUp } from 'lucide-react';
import { getStripe } from '../../../../lib/stripe-client';
import { stripeElementColors } from '../../../../lib/stripe-appearance';
import {
  buildBookingReturnUrl,
  isPaymentElementEnabled,
  mountStripePaymentUI,
  type PaymentResult,
  type StripePaymentHandle,
} from '../../../../lib/stripe-payment-ui';
import { AddressForm } from '../../../../components/address-form';
import { useCart } from '../../../../components/cart-context';
import { StickyActionBar, StickyActionMeta } from '../../../../components/sticky-action-bar';
import {
  defaultFutureSlot,
  dateKeyFromScheduledAt,
  formatSlotSummary,
  listBookingDays,
  listSlotsForDay,
  slotToIso,
} from '../../../../lib/booking-slots';

/** Short confirmation buzz. Progressive — absent where unsupported, never relied on. */
function buzz(ms = 10) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(ms);
}

interface Address {
  id: string;
  label: string;
  line1: string;
  line2: string | null;
  city: string;
  postcode: string;
  is_default: boolean;
}

interface Service {
  id: string;
  title: string;
  price_pence: number;
  duration_mins: number;
  bookingMode: 'provider_service' | 'service_sku';
  provider?: { id: string; full_name: string; avatar_url: string | null; rating_avg: number; kyc_status: string } | null;
  category: { name: string; slug: string };
}

const CheckoutSchema = z.object({
  addressId: z.string().min(1, 'Please select or add an address'),
  // Windows are London wall-clock; validating with `new Date(val)` would compare
  // the device's reading of that string against now.
  scheduledAt: z.string().refine((val) => {
    const d = londonWallTimeToUtc(val);
    return !isNaN(d.getTime()) && d.getTime() > Date.now();
  }, 'Choose a future date and time window'),
  paymentMethod: z.enum(['card', 'cash']),
  notes: z.string().max(500, 'Notes must be less than 500 characters').optional().nullable(),
  promoCode: z.string().optional().nullable(),
  preferPrevious: z.boolean().optional(),
});

type CheckoutFormValues = z.infer<typeof CheckoutSchema>;
type WizardStep = 'address' | 'schedule' | 'confirm';

const STEPS: { id: WizardStep; label: string }[] = [
  { id: 'address', label: 'Address' },
  { id: 'schedule', label: 'Date & time' },
  { id: 'confirm', label: 'Confirm & pay' },
];

type PreviousProvider = { id: string; full_name: string };

export function BookFlow({
  service,
  addresses: initialAddresses,
  walletBalance = 0,
  previousProvider = null,
  cardEnabled = true,
  initialStep = 'address',
  urlStep = null,
}: {
  service: Service;
  addresses: Address[];
  walletBalance?: number;
  previousProvider?: PreviousProvider | null;
  /** False when the server has no Stripe key — card option disabled, cash default. */
  cardEnabled?: boolean;
  /** Server-validated ?step= — the first paint already shows this step. */
  initialStep?: WizardStep;
  /** The raw URL step (null when absent/invalid) — wins over saved drafts. */
  urlStep?: WizardStep | null;
}) {
  const router = useRouter();
  const { cart, addons: cartAddons, removeFromCart } = useCart();
  // Add-ons ride along only when this page is the cart's primary item; a deep link
  // to another SKU books that SKU alone.
  const addons = cart?.id === service.id ? cartAddons : [];
  const addonIds = React.useMemo(() => addons.map((a) => a.id), [addons]);
  const addonKey = addonIds.join(',');
  // The just-booked item must not stay in the cart with a live Checkout button —
  // that's one tap from an accidental duplicate booking.
  const clearBookedItemFromCart = React.useCallback(() => {
    if (cart?.id === service.id) removeFromCart();
  }, [cart?.id, service.id, removeFromCart]);
  const [addresses, setAddresses] = React.useState<Address[]>(initialAddresses);
  const [applyWallet, setApplyWallet] = React.useState(false);
  const [step, setStep] = React.useState<WizardStep>(initialStep);
  const [adding, setAdding] = React.useState(addresses.length === 0);
  const [promoError, setPromoError] = React.useState<string | null>(null);
  const [promoBusy, setPromoBusy] = React.useState(false);
  const [promoDiscount, setPromoDiscount] = React.useState<{ type: 'percent' | 'fixed'; value: number } | null>(null);
  const [stepError, setStepError] = React.useState<string | null>(null);
  const [priceOpen, setPriceOpen] = React.useState(false);
  const [resumed, setResumed] = React.useState(false);

  const days = React.useMemo(() => listBookingDays(), []);

  const { control, handleSubmit, watch, setValue, trigger, reset, formState: { errors } } = useForm<CheckoutFormValues>({
    resolver: zodResolver(CheckoutSchema),
    defaultValues: {
      addressId: addresses.find((a) => a.is_default)?.id || addresses[0]?.id || '',
      scheduledAt: defaultFutureSlot(),
      paymentMethod: cardEnabled ? 'card' : 'cash',
      notes: '',
      promoCode: '',
      preferPrevious: Boolean(previousProvider),
    },
  });

  const selectedAddressId = watch('addressId');
  const selectedPaymentMethod = watch('paymentMethod');
  const selectedDate = watch('scheduledAt');
  const promoCodeValue = watch('promoCode');
  const selectedDayKey = dateKeyFromScheduledAt(selectedDate || defaultFutureSlot());
  const slots = React.useMemo(() => listSlotsForDay(selectedDayKey), [selectedDayKey]);

  const [paymentSecret, setPaymentSecret] = React.useState<string | null>(null);
  const [createdBookingId, setCreatedBookingId] = React.useState<string | null>(null);
  // Read by the Payment Element mount effect without retriggering it.
  const createdBookingIdRef = React.useRef<string | null>(null);
  createdBookingIdRef.current = createdBookingId;

  // A refresh used to silently reset the wizard to step 1. Persist step + fields
  // per service in sessionStorage; cleared once the booking is created. The URL
  // step (C4) wins when present — restoring the draft step on top of it showed
  // the "we kept your place" banner spuriously.
  const storageKey = `ua_book_${service.id}`;
  const urlStepRef = React.useRef(urlStep);
  urlStepRef.current = urlStep;
  const goToStep = React.useCallback((next: WizardStep, mode: 'push' | 'replace' = 'push') => {
    setStep(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('step', next);
      if (mode === 'push') window.history.pushState({ step: next }, '', url);
      else window.history.replaceState({ step: next }, '', url);
    } catch {
      /* non-browser render — state still updates */
    }
  }, []);
  React.useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const s = urlStepRef.current ?? 'address';
      url.searchParams.set('step', s);
      window.history.replaceState({ step: s }, '', url);
    } catch {
      /* non-browser render */
    }
    if (urlStepRef.current) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
      if (!saved?.values) return;
      if (!cardEnabled) saved.values.paymentMethod = 'cash';
      reset(saved.values);
      if (saved.step === 'schedule' || saved.step === 'confirm') {
        setStep(saved.step);
        try {
          const u = new URL(window.location.href);
          u.searchParams.set('step', saved.step);
          window.history.replaceState({ step: saved.step }, '', u);
        } catch {
          /* non-browser render */
        }
        // Restoring silently reads as "the app lost my place and put me here" —
        // say that we kept it.
        setResumed(true);
      }
    } catch {
      /* corrupted saved state — start fresh */
    }
    // Runs once on mount: it restores saved draft state, and re-running it when the
    // referenced values change would clobber what the user has since typed. No
    // eslint-disable directive here — react-hooks is not a registered plugin in this config,
    // so the directive itself was reported as an error.
  }, []);
  // Browser Back returns to the previous wizard step instead of leaving it.
  React.useEffect(() => {
    const onPop = () => {
      try {
        const raw = new URL(window.location.href).searchParams.get('step');
        const s: WizardStep = raw === 'schedule' || raw === 'confirm' ? raw : 'address';
        setStepError(null);
        setStep(s);
      } catch {
        /* ignore malformed URLs */
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const formSnapshot = JSON.stringify(watch());
  React.useEffect(() => {
    if (paymentSecret) return; // booking already created — nothing left to restore
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ step, values: JSON.parse(formSnapshot) }));
    } catch {
      /* storage full/unavailable — persistence is best-effort */
    }
  }, [step, formSnapshot, storageKey, paymentSecret]);
  const [payError, setPayError] = React.useState<string | null>(null);
  const [payBusy, setPayBusy] = React.useState(false);
  const [stripeElements, setStripeElements] = React.useState<any>(null);
  const [cardElementRef, setCardElementRef] = React.useState<any>(null);
  // C1: mount state for the Stripe card element. While paymentSecret is set
  // and the element has not fired `ready`, a Skeleton holds the layout.
  const [cardReady, setCardReady] = React.useState(false);
  const [cardState, setCardState] = React.useState<{ complete: boolean; error: string | null }>({
    complete: false,
    error: null,
  });
  // Payment Element path (NEXT_PUBLIC_PAYMENT_ELEMENT=1): the shared module owns
  // the Elements instance; the legacy card state above stays as the fallback.
  const paymentElementEnabled = isPaymentElementEnabled();
  const [payHandle, setPayHandle] = React.useState<StripePaymentHandle | null>(null);
  const [payReady, setPayReady] = React.useState(false);
  const [payComplete, setPayComplete] = React.useState(false);
  const [expressAvailable, setExpressAvailable] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [bookingError, setBookingError] = React.useState<string | null>(null);
  // Dedupe index hit (UA-09): the prior booking is live, so the way out is to
  // finish paying for it, not to retry here.
  const [duplicateBooking, setDuplicateBooking] = React.useState(false);
  const [cancelBusy, setCancelBusy] = React.useState(false);

  const applyPromo = async () => {
    if (!promoCodeValue || promoBusy) return;
    setPromoError(null);
    setPromoBusy(true);
    try {
      const sb = supabase();
      const { data, error } = await sb
        .from('promo_codes')
        .select('discount_type, discount_value, expires_at')
        .eq('code', promoCodeValue.toUpperCase())
        .single();
      if (error || !data) {
        setPromoError('Invalid promo code');
        setPromoDiscount(null);
        return;
      }
      if (data.expires_at && new Date(data.expires_at) < new Date()) {
        setPromoError('Promo code has expired');
        setPromoDiscount(null);
        return;
      }
      setPromoDiscount({
        type: data.discount_type as 'percent' | 'fixed',
        value: data.discount_value,
      });
    } catch {
      setPromoError('Error verifying promo code');
    } finally {
      setPromoBusy(false);
    }
  };

  // Server-computed net price (region/time pricing modifiers). Falls back to the
  // base price until the fetch lands — the server recomputes at booking create,
  // so this is display truth, not charge truth.
  const [netPence, setNetPence] = React.useState<number | null>(null);
  // C2: the /api/quote fetch is in flight — Confirm/Pay stay disabled and the
  // sticky total names the wait, so the amount never changes under an enabled
  // button.
  const [quoteBusy, setQuoteBusy] = React.useState(false);
  // The catalogue rate before region/time modifiers. Kept so the uplift can be
  // named on its own line instead of being baked invisibly into the item price.
  const [basePence, setBasePence] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!selectedAddressId || !selectedDate) return;
    const scheduledIso = slotToIso(selectedDate);
    let active = true;
    setQuoteBusy(true);
    fetch('/api/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...(service.bookingMode === 'provider_service'
          ? { provider_service_id: service.id }
          : { service_sku_id: service.id }),
        address_id: selectedAddressId,
        scheduled_at: scheduledIso,
        addon_sku_ids: addonIds,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        setQuoteBusy(false);
        setNetPence(typeof data?.net_pence === 'number' ? data.net_pence : null);
        setBasePence(typeof data?.base_pence === 'number' ? data.base_pence : null);
      })
      .catch(() => {
        if (!active) return;
        setQuoteBusy(false);
        setNetPence(null);
        setBasePence(null);
      });
    return () => {
      active = false;
    };
    // addonKey stands in for addonIds so a re-persisted cart with the same ids
    // does not refetch.
  }, [service.id, selectedAddressId, selectedDate, addonKey]);

  // Catalogue sum while the server quote is in flight.
  const listPricePence = service.price_pence + addons.reduce((s, a) => s + a.pricePence, 0);
  const totalDurationMins = service.duration_mins + addons.reduce((s, a) => s + a.durationMins, 0);

  const q = React.useMemo(() => {
    const promoObj = promoDiscount
      ? {
          id: 'promo-active',
          discount_type: promoDiscount.type,
          discount_value: promoDiscount.value,
        }
      : null;
    return quote(netPence ?? listPricePence, promoObj);
  }, [netPence, listPricePence, promoDiscount]);

  /**
   * Region / time-of-day modifiers move the charge away from the advertised rate.
   * Rendering only the adjusted figure under the service title hides the uplift
   * inside a number the customer thinks is the list price, so it gets its own
   * named row — the same disclosure rule the cancellation fee now follows. Shared
   * with the receipt on the booking page so both tell the same story.
   */
  const breakdown = React.useMemo(
    () =>
      priceBreakdown({
        prePromoPence: q.net_pence,
        basePence: netPence != null ? basePence : null,
        discountPence: q.discount_pence,
        // The summary total used to ignore the wallet toggle entirely, so it read
        // higher than the amount the Pay button charged. walletToApply mirrors the
        // server's cap and its 30p-floor give-back, so the two agree.
        walletPence:
          applyWallet && walletBalance > 0
            ? walletToApply(walletBalance, q.total_pence, selectedPaymentMethod)
            : 0,
        totalPence: q.total_pence,
      }),
    [
      q.net_pence,
      q.discount_pence,
      q.total_pence,
      netPence,
      basePence,
      applyWallet,
      walletBalance,
      selectedPaymentMethod,
    ],
  );

  React.useEffect(() => {
    if (!paymentSecret) return;
    if (!paymentElementEnabled) {
      let active = true;
      let card: any = null;
      setCardReady(false);
      setCardState({ complete: false, error: null });

      const initStripe = async () => {
        const stripe = await getStripe();
        if (!stripe || !active) return;

        const elements = stripe.elements();
        const { ink, muted } = stripeElementColors();
        card = elements.create('card', {
          style: {
            base: {
              fontSize: '15px',
              color: ink,
              fontFamily: 'Inter, system-ui, sans-serif',
              '::placeholder': { color: muted },
            },
          },
        });
        card.mount('#card-element');
        card.on('ready', () => {
          if (active) setCardReady(true);
        });
        card.on('change', (e: any) => {
          if (!active) return;
          setCardState({ complete: Boolean(e.complete), error: e.error?.message ?? null });
        });
        setStripeElements(stripe);
        setCardElementRef(card);
      };
      void initStripe();

      return () => {
        active = false;
        // "Cancel this booking" clears paymentSecret; the element must go with
        // it or the next confirm mounts a second card input over a dead one.
        try {
          card?.unmount();
        } catch {
          /* already gone */
        }
        setCardElementRef(null);
      };
    }

    // Payment Element path: one shared mount for wallets + card/other methods.
    let active = true;
    let handle: StripePaymentHandle | null = null;
    setPayReady(false);
    setPayComplete(false);
    setExpressAvailable(false);

    async function initPaymentElement() {
      // createdBookingId is set in the same batch as paymentSecret, so it is
      // present when this effect runs; fall back to the current URL otherwise.
      const bookingId = createdBookingIdRef.current;
      const returnUrl = bookingId
        ? buildBookingReturnUrl(bookingId)
        : (typeof window !== 'undefined' ? window.location.href : '');
      handle = await mountStripePaymentUI({
        clientSecret: paymentSecret as string,
        paymentElementId: 'payment-element',
        expressElementId: 'express-checkout-element',
        returnUrl,
        onPaymentReady: () => {
          if (active) setPayReady(true);
        },
        onPaymentChange: (state) => {
          if (active) setPayComplete(state.complete);
        },
        onExpressAvailable: (available) => {
          if (active) setExpressAvailable(available);
        },
        onExpressResult: (result) => {
          if (!active) return;
          // Wallet tap owns its own sheet UI, so there is no payBusy to clear —
          // but a failure must still surface instead of rejecting unhandled.
          handleElementResult(result).catch((e: unknown) => {
            if (active) setPayError(userFacingError(e, 'Payment did not go through. Try another method.'));
          });
        },
      });
      if (!active) {
        handle?.destroy();
        return;
      }
      setPayHandle(handle);
    }
    initPaymentElement();

    return () => {
      active = false;
      handle?.destroy();
      setPayHandle(null);
    };
    // createdBookingId is intentionally read via ref: it is set in the same
    // batch as paymentSecret, and re-running this mount on id change would
    // tear down a live Element mid-confirm.
  }, [paymentSecret]);

  /**
   * Back out after the booking row exists (UA-09). The row is created before
   * the card form, so without this the only exits were "pay" or "abandon a
   * live booking that blocks any retry on the dedupe index".
   */
  async function cancelUnpaidBooking() {
    if (!createdBookingId || cancelBusy) return;
    setCancelBusy(true);
    setPayError(null);
    try {
      const res = await fetch(`/api/bookings/${createdBookingId}/cancel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: 'Cancelled before payment' }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(typeof j.message === 'string' ? j.message : 'Could not cancel the booking.');
      }
      setPaymentSecret(null);
      setCreatedBookingId(null);
      setStripeElements(null);
      toast.success('Booking cancelled. Nothing was charged.');
    } catch (e: unknown) {
      setPayError(userFacingError(e, 'Could not cancel the booking. Try again or manage it from My bookings.'));
    } finally {
      setCancelBusy(false);
    }
  }

  /**
   * Route a Payment Element / Express Checkout result the same way wherever it
   * comes from (Pay button or wallet tap). Succeeded → receipt; async
   * `processing` (wallets, redirect methods) → tracking page, which reads the
   * payments row + realtime instead of trusting the redirect; anything else is
   * a visible error, never a silent stay.
   */
  async function handleElementResult(result: PaymentResult) {
    if (!createdBookingId) return;
    if (result.status === 'succeeded') {
      buzz();
      clearBookedItemFromCart();
      router.replace(`/book/success?id=${createdBookingId}`);
    } else if (result.status === 'processing') {
      clearBookedItemFromCart();
      router.replace(`/bookings/${createdBookingId}`);
    } else if (result.status === 'requires_action') {
      throw new Error('Additional authentication is required — try again or use another method.');
    } else {
      throw new Error(result.message);
    }
  }

  async function confirmPayment() {
    if (paymentElementEnabled && payHandle && paymentSecret && createdBookingId) {
      setPayBusy(true);
      setPayError(null);
      try {
        await handleElementResult(await payHandle.confirm());
      } catch (e: unknown) {
        setPayError(userFacingError(e, 'Payment did not go through. Try another method.'));
      } finally {
        setPayBusy(false);
      }
      return;
    }
    if (!stripeElements || !cardElementRef || !paymentSecret || !createdBookingId) return;
    setPayBusy(true);
    setPayError(null);
    try {
      const { paymentIntent, error: payErr } = await stripeElements.confirmCardPayment(paymentSecret, {
        payment_method: { card: cardElementRef },
      });
      if (payErr) throw new Error(payErr.message ?? 'Payment failed');
      if (paymentIntent?.status === 'succeeded') {
        buzz();
        clearBookedItemFromCart();
        router.replace(`/book/success?id=${createdBookingId}`);
      } else {
        throw new Error('Payment was not completed successfully.');
      }
    } catch (e: unknown) {
      setPayError(userFacingError(e, 'Payment did not go through. Check your card details and try again.'));
    } finally {
      setPayBusy(false);
    }
  }

  async function onCheckoutSubmit(values: CheckoutFormValues) {
    setBookingError(null);
    setDuplicateBooking(false);
    setSubmitting(true);
    try {
      const preferredProviderId =
        values.preferPrevious && previousProvider
          ? previousProvider.id
          : service.bookingMode === 'provider_service'
            ? service.provider?.id ?? null
            : null;

      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...(service.bookingMode === 'provider_service'
            ? { provider_service_id: service.id }
            : { service_sku_id: service.id }),
          address_id: values.addressId,
          scheduled_at: slotToIso(values.scheduledAt),
          payment_method: values.paymentMethod,
          promo_code: promoDiscount ? values.promoCode : null,
          apply_wallet: applyWallet && walletBalance > 0,
          notes: values.notes || null,
          preferred_provider_id: preferredProviderId,
          addon_sku_ids: addonIds,
        }),
      });
      if (res.status === 401) {
        const redirect = encodeURIComponent(
          typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/book',
        );
        router.push(`/login?redirect=${redirect}`);
        return;
      }
      if (res.status === 429) {
        throw new Error('Too many booking attempts. Please wait a moment and try again.');
      }
      if (!res.ok) {
        // The route answers { code, message }: `message` is written for people,
        // `code` is stable for branching. Older shapes fall through the same
        // userFacingError filter, so raw codes / Postgres text never print.
        const j = await res.json().catch(() => ({}));
        if (j?.code === 'duplicate_booking') setDuplicateBooking(true);
        throw new Error(typeof j?.message === 'string' ? j.message : '');
      }
      const data = await res.json();
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        /* best-effort cleanup; a failure here must not block the booking */
      }
      if (values.paymentMethod === 'card' && data.payment?.clientSecret) {
        setPaymentSecret(data.payment.clientSecret);
        setCreatedBookingId(data.booking.id);
        goToStep('confirm', 'replace');
      } else {
        buzz();
        clearBookedItemFromCart();
        router.replace(`/book/success?id=${data.booking.id}`);
      }
    } catch (e: unknown) {
      setBookingError(userFacingError(e, 'We could not create your booking. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  const handleAddNewAddress = (newAddrId: string) => {
    const sb = supabase();
    sb.from('addresses')
      .select('*')
      .eq('id', newAddrId)
      .single()
      .then(({ data }) => {
        if (data) {
          const mapped: Address = {
            id: data.id,
            label: data.label,
            line1: data.line1,
            line2: data.line2,
            city: data.city,
            postcode: data.postcode,
            is_default: data.is_default || false,
          };
          setAddresses((prev) => [...prev, mapped]);
          setValue('addressId', mapped.id);
          setAdding(false);
        }
      });
  };

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  async function goNext() {
    setStepError(null);
    if (step === 'address') {
      const ok = await trigger('addressId');
      if (!ok || !selectedAddressId) {
        setStepError('Select or add a service address to continue.');
        return;
      }
      goToStep('schedule');
      return;
    }
    if (step === 'schedule') {
      const ok = await trigger('scheduledAt');
      if (!ok) {
        setStepError(errors.scheduledAt?.message ?? 'Choose a date and time window.');
        return;
      }
      goToStep('confirm');
    }
  }

  function goBack() {
    setStepError(null);
    if (step === 'schedule') goToStep('address');
    if (step === 'confirm' && !paymentSecret) goToStep('schedule');
  }

  const addrSummary = (() => {
    const addr = addresses.find((a) => a.id === selectedAddressId);
    if (!addr) return 'No address selected';
    return `${addr.label} · ${[addr.line1, addr.postcode].filter(Boolean).join(', ')}`;
  })();

  // One definition, rendered in the desktop aside and in the mobile price sheet.
  // These were two divergent copies; the promo state is shared, so both stay in
  // step and only one of them is ever on screen. The input id is parameterised
  // because BOTH copies are always in the DOM (the sheet mounts closed) — a
  // duplicate id made the sheet's label focus the hidden aside input.
  const priceAdjustments = (promoId: string) => (
    <div className="space-y-2">
      <label htmlFor={promoId} className="block text-xs font-bold text-ink">
        Promo code
      </label>
      <div className="flex gap-2">
        <Input
          id={promoId}
          placeholder="e.g. SAVE10"
          value={promoCodeValue || ''}
          onChange={(e) => setValue('promoCode', e.target.value.toUpperCase())}
          className="flex-1 font-mono-utility text-xs uppercase"
          disabled={!!promoDiscount || Boolean(paymentSecret)}
          autoComplete="off"
        />
        {promoDiscount ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setPromoDiscount(null);
              setValue('promoCode', '');
            }}
            disabled={Boolean(paymentSecret)}
          >
            Clear
          </Button>
        ) : (
          <Button type="button" onClick={applyPromo} disabled={!promoCodeValue || promoBusy}>
            {promoBusy ? 'Applying…' : 'Apply'}
          </Button>
        )}
      </div>
      {promoError && (
        <p role="alert" className="text-caption font-medium text-danger">
          {promoError}
        </p>
      )}
      {promoDiscount && (
        <p className="flex items-center gap-1 text-caption font-medium text-success-deep">
          <CheckCircle2 className="h-3 w-3" /> Promo applied
        </p>
      )}
      {walletBalance > 0 && (
        <label className="mt-2 flex tap items-center gap-2 text-xs text-ink">
          <input
            type="checkbox"
            checked={applyWallet}
            onChange={(e) => setApplyWallet(e.target.checked)}
            className="h-5 w-5 rounded border-hairline accent-[rgb(var(--accent))]"
            disabled={Boolean(paymentSecret)}
          />
          Apply wallet credit ({pence(walletBalance)} available)
        </label>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl py-4 pb-36 lg:py-6 lg:pb-8">
      <div className="mb-5">
        <h1 className="font-display text-2xl font-bold text-ink">Book {service.title}</h1>
        <p className="mt-1 text-sm text-muted">
          One step at a time. We&apos;ll match a verified professional after you confirm. Preference is a soft
          request, not a guarantee.
        </p>
      </div>

      {resumed && (
        <div
          role="status"
          className="mb-5 flex items-center gap-3 rounded-xl border border-hairline bg-white px-4 py-3 text-sm text-charcoal shadow-card"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success-deep" aria-hidden />
          <span className="flex-1">We saved your progress. You&apos;re back where you left off.</span>
          <button
            type="button"
            onClick={() => setResumed(false)}
            aria-label="Dismiss"
            className="tap -my-2 -mr-2 shrink-0 rounded-lg px-2 text-muted hover:text-ink"
          >
            ✕
          </button>
        </div>
      )}

      {/* Progress strip */}
      <ol className="mb-6 flex items-center gap-1 sm:gap-2" aria-label="Booking progress">
        {STEPS.map((s, i) => {
          const done = i < stepIndex;
          const current = i === stepIndex;
          return (
            <li key={s.id} className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                    current
                      ? 'bg-accent text-on-accent animate-pop-in'
                      : done
                        ? 'bg-success/15 text-success-deep'
                        : 'bg-surface-sunk text-muted'
                  }`}
                  aria-current={current ? 'step' : undefined}
                >
                  {done ? (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    i + 1
                  )}
                </span>
                <span
                  className={`truncate text-caption font-semibold sm:text-caption ${
                    current ? 'text-ink' : 'text-muted'
                  }`}
                >
                  {s.label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`mb-4 h-0.5 w-full max-w-[40px] sm:max-w-[64px] ${done ? 'bg-ink' : 'bg-hairline'}`} />
              )}
            </li>
          );
        })}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        {/* min-w-0: grid items default to min-width:auto, so the 14-day date strip's
            max-content width was stretching the whole page to 826px on mobile */}
        <div className="min-w-0 space-y-4">
          <Card className="flex items-center justify-between gap-4 border border-hairline bg-white p-4 shadow-card">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-ink">{service.title}</span>
                <Badge tone="success">Vetted pro matched after booking</Badge>
              </div>
              {addons.length > 0 && (
                <ul className="mt-1 text-xs text-ink">
                  {addons.map((a) => (
                    <li key={a.id}>+ {a.title} · {pence(a.pricePence)}</li>
                  ))}
                </ul>
              )}
              <div className="mt-1 text-xs text-muted">{formatDuration(totalDurationMins)} · Choose your preferred time window below</div>
            </div>
            <div className="text-right">
              {/* The catalogue price this checkout starts from — not a floor. */}
              <div className="text-caption uppercase tracking-wide text-muted">Price</div>
              <div className="font-mono-utility text-sm font-extrabold tabular-nums text-ink">{pence(listPricePence)}</div>
            </div>
          </Card>

          <form onSubmit={handleSubmit(onCheckoutSubmit)} className="space-y-4">
            {step === 'address' && (
              <section className="step-in space-y-4 rounded-2xl border border-hairline bg-white p-4 shadow-card">
                <h2 className="text-base font-bold text-ink">Where should we come?</h2>
                <Controller
                  control={control}
                  name="addressId"
                  render={({ field }) => (
                    <div className="space-y-2">
                      {addresses.length > 0 && !adding && (
                        // The label/radio pairs below are a single choice, so
                        // the group carries the name and the error link; the
                        // inputs carry aria-invalid, which is not valid on the
                        // group itself.
                        <div
                          role="radiogroup"
                          aria-label="Choose an address"
                          aria-describedby={errors.addressId ? 'addressId-error' : undefined}
                          className="grid gap-2"
                        >
                          {addresses.map((a) => (
                            <label
                              key={a.id}
                              className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                                field.value === a.id
                                  ? 'border-accent bg-accent/5'
                                  : 'border-hairline hover:bg-bg/25'
                              }`}
                            >
                              <input
                                type="radio"
                                name="addressId"
                                value={a.id}
                                checked={field.value === a.id}
                                onChange={() => field.onChange(a.id)}
                                aria-invalid={errors.addressId ? true : undefined}
                                className="mt-1 h-5 w-5 accent-[rgb(var(--accent))]"
                              />
                              <div className="flex-1">
                                <div className="flex items-center gap-1.5 text-sm font-bold text-ink">
                                  <MapPin className="h-3.5 w-3.5 text-muted" />
                                  {a.label}
                                  {a.is_default && (
                                    <span className="ml-1 text-xs font-normal text-muted">(Default)</span>
                                  )}
                                </div>
                                <div className="mt-1 text-xs leading-normal text-muted">
                                  {[a.line1, a.line2, a.city, a.postcode].filter(Boolean).join(', ')}
                                </div>
                              </div>
                            </label>
                          ))}
                          <button
                            type="button"
                            onClick={() => setAdding(true)}
                            className="mt-1 flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-accent-deep"
                          >
                            <Plus className="h-4 w-4" aria-hidden /> Add a new address
                          </button>
                        </div>
                      )}
                      {(adding || addresses.length === 0) && (
                        <div className="rounded-xl border border-dashed border-hairline p-4">
                          <AddressForm
                            onAdded={handleAddNewAddress}
                            onCancel={addresses.length ? () => setAdding(false) : undefined}
                          />
                        </div>
                      )}
                      {errors.addressId && (
                        <p id="addressId-error" role="alert" className="mt-1 text-xs text-danger">
                          {errors.addressId.message}
                        </p>
                      )}
                    </div>
                  )}
                />
              </section>
            )}

            {step === 'schedule' && (
              <section className="step-in divide-y divide-hairline rounded-2xl border border-hairline bg-white p-4 shadow-card">
                {/* The day and window pickers are radios (roving tabIndex, arrows
                    move and select) following the address radiogroup pattern.
                    The group carries the error link; aria-invalid is not valid
                    on group/radio roles and is deliberately absent. */}
                <div
                  role="group"
                  aria-label="Pick a date and window"
                  aria-describedby={errors.scheduledAt ? 'scheduledAt-error' : undefined}
                  className="pb-4"
                >
                  <h2 id="book-slot-heading" className="text-base font-bold text-ink">Pick a date &amp; window</h2>
                  <p className="mt-1 text-xs text-muted">
                    These are platform booking windows, not live diary slots. We match a verified pro after you
                    confirm.
                  </p>
                </div>

                <div className="py-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Date</p>
                  <div
                    role="radiogroup"
                    aria-labelledby="book-slot-heading"
                    className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-none"
                  >
                    {days.map((day, di) => {
                      const selected = day.dateKey === selectedDayKey;
                      return (
                        <button
                          key={day.dateKey}
                          id={`book-day-${day.dateKey}`}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          tabIndex={selected ? 0 : -1}
                          onClick={() => {
                            const nextSlots = listSlotsForDay(day.dateKey);
                            const open = nextSlots.find((s) => !s.disabled) ?? nextSlots[0];
                            if (open) setValue('scheduledAt', open.value, { shouldValidate: true });
                          }}
                          onKeyDown={(e) => {
                            if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
                            e.preventDefault();
                            let ni = di;
                            if (e.key === 'Home') ni = 0;
                            else if (e.key === 'End') ni = days.length - 1;
                            else ni = (di + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + days.length) % days.length;
                            const next = days[ni];
                            const nextSlots = listSlotsForDay(next.dateKey);
                            const open = nextSlots.find((s) => !s.disabled) ?? nextSlots[0];
                            if (open) setValue('scheduledAt', open.value, { shouldValidate: true });
                            requestAnimationFrame(() => {
                              document.getElementById(`book-day-${next.dateKey}`)?.focus();
                            });
                          }}
                          aria-label={day.isToday ? `Today, ${day.label}` : day.label}
                          className={`tap flex min-h-14 min-w-[4.25rem] shrink-0 flex-col items-center justify-center rounded-xl border px-2 py-2 transition-colors active:scale-[0.98] ${
                            selected
                              ? 'border-ink bg-ink text-bg'
                              : 'border-hairline bg-white text-muted hover:border-accent'
                          }`}
                        >
                          {/* "Today" in place of the weekday: the chip is the only
                              place a customer learns which day is which. */}
                          <span className="text-caption font-semibold uppercase">
                            {day.isToday ? 'Today' : day.weekday}
                          </span>
                          <span
                            className={`text-lg font-extrabold leading-none ${selected ? 'text-bg' : 'text-ink'}`}
                          >
                            {day.dayNum}
                          </span>
                          <span className="text-caption">{day.monthShort}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="py-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Time window</p>
                  <div
                    role="radiogroup"
                    aria-labelledby="book-slot-heading"
                    className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                  >
                    {slots.map((slot, si) => {
                      const selected = selectedDate === slot.value;
                      return (
                        <button
                          key={slot.value}
                          id={`book-slot-${si}`}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          tabIndex={selected ? 0 : -1}
                          disabled={slot.disabled}
                          onClick={() => setValue('scheduledAt', slot.value, { shouldValidate: true })}
                          onKeyDown={(e) => {
                            if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
                            e.preventDefault();
                            const openIdx = slots.map((s, i) => ({ s, i })).filter(({ s }) => !s.disabled).map(({ i }) => i);
                            if (!openIdx.length) return;
                            const at = openIdx.indexOf(si);
                            let ni: number;
                            if (e.key === 'Home') ni = openIdx[0];
                            else if (e.key === 'End') ni = openIdx[openIdx.length - 1];
                            else {
                              const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
                              ni = openIdx[(at + step + openIdx.length) % openIdx.length];
                            }
                            setValue('scheduledAt', slots[ni].value, { shouldValidate: true });
                            requestAnimationFrame(() => {
                              document.getElementById(`book-slot-${ni}`)?.focus();
                            });
                          }}
                          className={`tap flex min-h-12 flex-col items-center justify-center rounded-xl border px-3 py-2 text-sm font-semibold transition-colors active:scale-[0.98] ${
                            slot.disabled
                              ? 'cursor-not-allowed border-hairline bg-surface-sunk text-muted'
                              : selected
                                ? 'border-ink bg-ink text-bg'
                                : 'border-hairline bg-white text-ink hover:border-accent'
                          }`}
                        >
                          {/* Unavailable windows carried strike-through at ~2:1 — a
                              state signalled by colour alone, below any legible
                              contrast. Say "Past" as well. */}
                          <span className={slot.disabled ? 'line-through' : undefined}>
                            {slot.rangeLabel}
                          </span>
                          {slot.disabled && (
                            <span className="text-caption font-medium leading-none">Past</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {errors.scheduledAt && (
                    <p id="scheduledAt-error" role="alert" className="mt-2 text-xs text-danger">
                      {errors.scheduledAt.message}
                    </p>
                  )}
                </div>

                <div className="py-4">
                  <Controller
                    control={control}
                    name="notes"
                    render={({ field }) => (
                      <Field label="Notes for the professional (optional)" htmlFor="booking-notes">
                        <Textarea
                          id="booking-notes"
                          placeholder="e.g. key box code, gate entry, parking"
                          value={field.value || ''}
                          onChange={(e) => field.onChange(e.target.value.slice(0, 500))}
                          rows={3}
                          maxLength={500}
                        />
                        <p className="mt-1 text-right text-xs text-muted">{(field.value || '').length}/500</p>
                      </Field>
                    )}
                  />
                </div>

                {previousProvider && (
                  <div className="py-4">
                    <Controller
                      control={control}
                      name="preferPrevious"
                      render={({ field }) => (
                        <label className="flex min-h-12 cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={Boolean(field.value)}
                            onChange={(e) => field.onChange(e.target.checked)}
                            className="mt-0.5 h-5 w-5 accent-[rgb(var(--accent))]"
                          />
                          <span className="text-sm text-ink">
                            <span className="font-medium">
                              Prefer {previousProvider.full_name} from last time
                            </span>
                            <span className="mt-0.5 block text-xs text-muted">
                              Soft request only. We&apos;ll try if they&apos;re available for this window.
                            </span>
                          </span>
                        </label>
                      )}
                    />
                  </div>
                )}
              </section>
            )}

            {step === 'confirm' && (
              <section className="step-in divide-y divide-hairline rounded-2xl border border-hairline bg-white p-4 shadow-card">
                <h2 className="pb-4 text-base font-bold text-ink">Confirm &amp; pay</h2>

                <div className="divide-y divide-hairline py-3 text-sm">
                  <div className="flex justify-between gap-3 py-2.5">
                    <span className="text-muted">Service</span>
                    <span className="text-right font-medium text-ink">{service.title}</span>
                  </div>
                  <div className="flex justify-between gap-3 py-2.5">
                    <span className="text-muted">Address</span>
                    <span className="text-right font-medium text-ink">{addrSummary}</span>
                  </div>
                  <div className="flex justify-between gap-3 py-2.5">
                    <span className="text-muted">When</span>
                    <span className="text-right font-medium text-ink">{formatSlotSummary(selectedDate)}</span>
                  </div>
                </div>

                <Controller
                  control={control}
                  name="paymentMethod"
                  render={({ field }) => (
                    <div className="space-y-3 py-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Payment</p>
                      <div className="grid gap-3">
                        <label
                          className={`flex min-h-14 cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-colors ${
                            field.value === 'card' ? 'border-accent bg-accent/5' : 'border-hairline'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-sm font-bold text-ink">
                            <input
                              type="radio"
                              name="payMethod"
                              checked={field.value === 'card'}
                              onChange={() => {
                                field.onChange('card');
                                // Warm up Stripe.js while the user is still on this step — the
                                // v3 download overlaps the later PaymentIntent round-trip.
                                void getStripe();
                              }}
                              className="accent-[rgb(var(--accent))]"
                              disabled={Boolean(paymentSecret) || !cardEnabled}
                            />
                            <CreditCard className="h-4 w-4 text-muted" />
                            Pay now
                          </div>
                          <span className="ml-6 text-xs text-muted">
                            {cardEnabled
                              ? (paymentElementEnabled
                                ? 'Cards and other payment methods via Stripe. Secures your booking window and reduces no-shows. Charged on the next step, after you choose how to pay.'
                                : 'Card via Stripe. Secures your booking window and reduces no-shows. Charged on the next step, after you enter your card.')
                              : 'Card payments are not available in this environment yet.'}
                          </span>
                        </label>

                        <label
                          className={`flex min-h-14 cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-colors ${
                            field.value === 'cash' ? 'border-accent bg-accent/5' : 'border-hairline'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-sm font-bold text-ink">
                            <input
                              type="radio"
                              name="payMethod"
                              checked={field.value === 'cash'}
                              onChange={() => field.onChange('cash')}
                              className="accent-[rgb(var(--accent))]"
                              disabled={Boolean(paymentSecret)}
                            />
                            <Banknote className="h-4 w-4 text-muted" />
                            Pay after service
                          </div>
                          <span className="ml-6 text-xs text-muted">
                            Cash to the professional after the job. Confirm payment in-app when done. Invoice and
                            payment link may also be sent.
                          </span>
                        </label>
                      </div>

                      {field.value === 'card' && paymentSecret && (
                        paymentElementEnabled ? (
                          <div className="mt-2 space-y-3 rounded-xl border border-hairline bg-bg/50 p-4">
                            <span className="block font-mono-utility text-xs text-muted">Secure payment</span>
                            {/* Express wallets (Apple Pay / Google Pay / Link) when the
                                device supports them; hidden otherwise so the Payment
                                Element below is the whole story. */}
                            <div
                              id="express-checkout-element"
                              aria-hidden={expressAvailable ? undefined : true}
                              className={expressAvailable ? '' : 'hidden'}
                            />
                            {!payReady && (
                              <Skeleton aria-busy="true" aria-hidden={false} className="p-3.5 text-xs text-muted">
                                Loading secure payment form…
                              </Skeleton>
                            )}
                            <div
                              id="payment-element"
                              aria-hidden={!payReady || undefined}
                              className={`rounded-xl border border-hairline bg-white p-3.5 shadow-inner ${payReady ? '' : 'hidden'}`}
                            />
                            {payError && (
                              <p role="alert" className="text-xs font-medium text-danger">
                                {payError}
                              </p>
                            )}
                            {/* The booking row already exists at this point; this is
                                the way back out that does not leave a live, unpaid
                                booking blocking every retry (UA-09). */}
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={cancelUnpaidBooking}
                              disabled={payBusy || cancelBusy}
                              className="tap w-full text-danger hover:bg-danger/10"
                            >
                              {cancelBusy ? 'Cancelling…' : 'Cancel this booking'}
                            </Button>
                          </div>
                        ) : (
                        <div className="mt-2 space-y-3 rounded-xl border border-hairline bg-bg/50 p-4">
                          <span className="block font-mono-utility text-xs text-muted">Secure card input</span>
                          {!cardReady && (
                            <Skeleton aria-busy="true" aria-hidden={false} className="p-3.5 text-xs text-muted">
                              Loading secure card form…
                            </Skeleton>
                          )}
                          <div
                            id="card-element"
                            aria-hidden={!cardReady || undefined}
                            className={`rounded-xl border border-hairline bg-white p-3.5 shadow-inner ${cardReady ? '' : 'hidden'}`}
                          />
                          {cardState.error && (
                            <p role="alert" className="text-xs font-medium text-danger">
                              {cardState.error}
                            </p>
                          )}
                          {payError && (
                            <p role="alert" className="text-xs font-medium text-danger">
                              {payError}
                            </p>
                          )}
                          {/* The booking row already exists at this point; this is
                              the way back out that does not leave a live, unpaid
                              booking blocking every retry (UA-09). */}
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={cancelUnpaidBooking}
                            disabled={payBusy || cancelBusy}
                            className="tap w-full text-danger hover:bg-danger/10"
                          >
                            {cancelBusy ? 'Cancelling…' : 'Cancel this booking'}
                          </Button>
                        </div>
                        )
                      )}
                    </div>
                  )}
                />

                <p className="pt-2 text-center text-xs text-muted">
                  {CANCELLATION_POLICY}{' '}
                  <Link href="/cancellation" className="font-medium text-accent-deep underline underline-offset-2">
                    Cancellation policy
                  </Link>
                </p>

                {bookingError && (
                  <p role="alert" className="pt-3 text-center text-sm font-medium text-danger">
                    {bookingError}
                    {duplicateBooking && (
                      <>
                        {' '}
                        <Link
                          href={createdBookingId ? `/bookings/${createdBookingId}` : '/bookings'}
                          className="font-bold text-accent-deep underline underline-offset-2"
                        >
                          Finish paying
                        </Link>
                      </>
                    )}
                  </p>
                )}
              </section>
            )}

            {/* The step-level blocker. Without role="alert" a screen-reader user
                pressed Continue, nothing moved, and nothing was said. */}
            {(stepError || (step === 'address' && errors.addressId)) && step !== 'confirm' && (
              <p role="alert" className="text-center text-sm text-danger">
                {stepError}
              </p>
            )}

            {/* Desktop inline: Back / Next / Confirm (mobile uses the sticky bar) */}
            <div className="hidden items-center justify-between gap-3 lg:flex">
              {step !== 'address' && !paymentSecret ? (
                <Button type="button" variant="outline" onClick={goBack} className="min-h-12 shrink-0 px-4">
                  <ChevronLeft className="h-4 w-4" />
                  <span className="ml-1.5">Back</span>
                </Button>
              ) : (
                <div className="min-w-[2.75rem]" />
              )}

              {step !== 'confirm' ? (
                <Button type="button" onClick={goNext} className="min-h-12 px-8">
                  Next
                </Button>
              ) : selectedPaymentMethod === 'card' && paymentSecret ? (
                <Button type="button" onClick={confirmPayment} disabled={payBusy || quoteBusy || (paymentElementEnabled ? !payComplete : !cardState.complete)} className="min-h-12 px-8">
                  {payBusy ? 'Processing payment…' : `Pay ${pence(q.total_pence)}`}
                </Button>
              ) : (
                <Button type="submit" disabled={submitting || quoteBusy || !selectedAddressId} className="min-h-12 px-8">
                  {submitting ? 'Booking…' : `Confirm booking ${pence(q.total_pence)}`}
                </Button>
              )}
            </div>
          </form>
        </div>

        <aside className="hidden space-y-4 lg:sticky lg:top-6 lg:block lg:self-start">
          <Card className="space-y-4 border border-hairline bg-white p-4 shadow-card">
            <h3 className="border-b border-hairline pb-2 font-display text-lg font-bold text-ink">
              Order summary
            </h3>
            <PriceSummary
              itemLabel={service.title}
              netPence={breakdown.netPence}
              vatPence={q.vat_pence}
              totalPence={q.total_pence}
              discountPence={q.discount_pence}
              extraLines={breakdown.extraLines}
            />
            <div className="border-t border-hairline pt-3">{priceAdjustments('promo-code')}</div>
          </Card>
        </aside>
      </div>

      {/* Mobile sticky: Back / Next / Confirm */}
      <StickyActionBar>
        {step !== 'address' && !paymentSecret ? (
          <Button type="button" variant="outline" onClick={goBack} className="min-h-12 shrink-0 px-3">
            <ChevronLeft className="h-4 w-4" />
            <span className="sr-only sm:not-sr-only sm:ml-1">Back</span>
          </Button>
        ) : (
          <div className="min-w-[2.75rem]" />
        )}

        {/* Tapping the total opens the same breakdown the desktop aside shows.
            Mobile used to get a bare number with no way to see what made it up. */}
        <button
          type="button"
          onClick={() => setPriceOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={priceOpen}
          className="min-w-0 flex-1 rounded-lg px-1 py-1 text-left transition duration-fast hover:bg-bg"
        >
          <StickyActionMeta
            label="Total"
            value={
              quoteBusy ? (
                <span className="text-muted">Updating price…</span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  {pence(q.total_pence)}
                  <ChevronUp className="h-4 w-4 text-muted" aria-hidden />
                </span>
              )
            }
          />
          <span className="sr-only">Show price breakdown</span>
        </button>

        {step !== 'confirm' ? (
          <Button type="button" onClick={goNext} className="min-h-12 px-5">
            Next
          </Button>
        ) : selectedPaymentMethod === 'card' && paymentSecret ? (
          <Button type="button" onClick={confirmPayment} disabled={payBusy || quoteBusy || (paymentElementEnabled ? !payComplete : !cardState.complete)} className="min-h-12 px-5">
            {payBusy ? 'Processing…' : `Pay ${pence(q.total_pence)}`}
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => handleSubmit(onCheckoutSubmit)()}
            disabled={submitting || quoteBusy || !selectedAddressId}
            className="min-h-12 px-5"
          >
            {submitting ? 'Booking…' : 'Confirm'}
          </Button>
        )}
      </StickyActionBar>

      <BottomSheet
        open={priceOpen}
        onClose={() => setPriceOpen(false)}
        title="Price breakdown"
        className="lg:hidden"
      >
        <div className="space-y-4">
          <PriceSummary
            itemLabel={service.title}
            netPence={breakdown.netPence}
            vatPence={q.vat_pence}
            totalPence={q.total_pence}
            discountPence={q.discount_pence}
            extraLines={breakdown.extraLines}
          />
          <div className="border-t border-hairline pt-3">{priceAdjustments('promo-code-sheet')}</div>
        </div>
      </BottomSheet>
    </div>
  );
}
