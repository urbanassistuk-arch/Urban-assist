# Exploration Report: Milestone 3 (P1b Features 12 & 15: Offer Acceptance, Locking, Expiration Suppression, Non-Queued Auth/KYC)

## 1. Observation

### 1.1 Offer Acceptance & Locking Server Implementation
- **File**: `packages/domain/src/matching/services/matching-engine.ts`
  - **Lines 416-418**:
    ```ts
    const offerLockKey = `lock:offer:${offerId}`;
    const locked = await acquireLock(offerLockKey);
    if (!locked) throw new Error('offer_locked');
    ```
    Direct observation: Redis per-offer locking is acquired using a 5-second TTL (`TTL.CONCURRENCY_LOCK`), releasing in the `finally` block at line 560.
  - **Lines 424-429**:
    ```ts
    const { data: offer, error } = await db
      .from('booking_offers')
      .select('*')
      .eq('id', offerId)
      .single();
    if (error || !offer) throw error ?? new Error('offer_not_found');
    if (offer.provider_id !== providerId) throw new Error('forbidden');
    if (offer.status !== 'pending') throw new Error('offer_no_longer_pending');
    ```
    Direct observation: When an offer has already been accepted (`offer.status === 'accepted'`) and the provider retries the accept request (e.g. following a lost network response or replayer action), line 429 unconditionally throws `new Error('offer_no_longer_pending')`. It does NOT return idempotent success when the offer was already won by this provider.
  - **Lines 435-442**:
    ```ts
    if (!accept && new Date(offer.responds_by) < new Date()) {
      await db
        .from('booking_offers')
        .update({ status: 'expired', responded_at: new Date().toISOString() })
        .eq('id', offerId);
      const next = await sendNextOffer(db, offer.booking_id);
      return { result: 'expired' as const, next, bookingId };
    }
    ```
    Direct observation: Only decline requests (`!accept`) evaluate expiration here. For accept requests (`accept === true`), there is no expiration check against the 10-second grace period boundary (`offer.responds_by + 10_000ms`).
  - **Lines 464-519 (`claim_booking_for_provider` call and empty result handling)**:
    ```ts
    const { data: claimed, error: assignError } = await db.rpc('claim_booking_for_provider', {
      p_booking_id: offer.booking_id,
      p_provider_id: providerId,
    });
    ...
    const assigned = Array.isArray(claimed) ? claimed[0] : claimed;
    if (!assigned) {
      // The provider did accept — another provider simply won the race. Tagged so
      // recompute_acceptance treats it as a system outcome rather than a missed offer.
      await db
        .from('booking_offers')
        .update({
          status: 'expired',
          responded_at: new Date().toISOString(),
          decline_reason: 'taken_by_other',
          resolved_by_system: true,
        })
        .eq('id', offerId)
        .eq('status', 'pending');
      return { result: 'expired' as const, next: null, bookingId };
    }
    ```
    Direct observation: If a previous request already succeeded in assigning the booking (`bookings.provider_id = providerId`), the Postgres function `claim_booking_for_provider` returns 0 rows because `b.provider_id is null` evaluates to false (`supabase/migrations/202608080003_duration_aware_overlap.sql:313`). Currently, `matching-engine.ts:505` unconditionally treats `!assigned` as "another provider won the race", marks the offer as `expired` with reason `'taken_by_other'`, and returns `{ result: 'expired' }`! It never checks whether `bookings.provider_id === providerId`.

### 1.2 Offer Expiration Implementation
- **File**: `packages/domain/src/matching/services/matching-engine.ts`
  - **Lines 577-594 (`expireOfferIfStale`)**:
    ```ts
    export async function expireOfferIfStale(
      db: SupabaseClient,
      offerId: string,
    ) {
      const { data: offer } = await db
        .from('booking_offers')
        .select('*')
        .eq('id', offerId)
        .single();
      if (!offer || offer.status !== 'pending') return { changed: false };
      if (new Date(offer.responds_by) > new Date()) return { changed: false };
      await db
        .from('booking_offers')
        .update({ status: 'expired', responded_at: new Date().toISOString() })
        .eq('id', offerId);
      await sendNextOffer(db, offer.booking_id);
      return { changed: true };
    }
    ```
    Direct observation:
    1. `expireOfferIfStale` acquires NO Redis lock (`lock:offer:${offerId}`). A concurrent `expireOfferIfStale` call can execute while `respondToOffer` is in-flight.
    2. `new Date(offer.responds_by) > new Date()` expires the offer immediately when `Date.now() > responds_by`, without applying the required 10-second grace period (`now > responds_by + 10_000ms`).

### 1.3 Client Offer Acceptance & Timer Suppression
- **File**: `apps/provider/app/(app)/offer-card.tsx`
  - **Lines 57-70**:
    ```ts
    React.useEffect(() => {
      if (initiallyStale.current) return;
      const t = setInterval(() => {
        const left = Math.max(0, Math.floor((respondsBy - Date.now()) / 1000));
        setSecsLeft(left);
        if (left === 0) {
          clearInterval(t);
          fetch(`/api/offers/${offer.id}/expire`, { method: 'POST' })
            .catch(() => {})
            .finally(() => onResolved());
        }
      }, 1000);
      return () => clearInterval(t);
    }, [respondsBy, onResolved]);
    ```
  - **Lines 75-84**:
    ```ts
    async function respond(accept: boolean) {
      setBusy(accept ? 'accept' : 'decline');
      setErr(null);
      try {
        const res = await fetch(`/api/offers/${offer.id}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ accept }),
        });
    ```
    Direct observation: If `left === 0` occurs while `busy === 'accept'` (the accept request is in-flight across the network), the interval fires `POST /api/offers/${offer.id}/expire` and calls `onResolved()`. There is no check to suppress `/expire` when an accept request is in-flight.

### 1.4 Test Suite Contracts & Oracle Assertions
- **File**: `tests/e2e-provider-apk/support/contracts.ts`
  - **Lines 433-450**:
    ```ts
    export function evaluateOfferAcceptance(
      offer: { id: string; status: 'open' | 'accepted' | 'expired'; lockedByProviderId?: string; expiresAt: number },
      providerId: string,
      now: number
    ): { outcome: 'won' | 'duplicate_win' | 'conflict_taken' | 'expired'; status: number } {
      if (offer.status === 'accepted' && offer.lockedByProviderId === providerId) {
        return { outcome: 'duplicate_win', status: 200 };
      }
      if (offer.status === 'accepted' && offer.lockedByProviderId !== providerId) {
        return { outcome: 'conflict_taken', status: 409 };
      }
      // 10s grace period on expiration
      const gracePeriodMs = 10_000;
      if (now > offer.expiresAt + gracePeriodMs) {
        return { outcome: 'expired', status: 410 };
      }
      return { outcome: 'won', status: 200 };
    }
    ```
- **File**: `tests/e2e-provider-apk/tier2-boundaries.spec.ts`
  - **Lines 365-385**:
    ```ts
    describe('Offer Acceptance Grace Period Boundary', () => {
      it('accepts offer at exact 10,000ms grace boundary, but rejects at 10,001ms', () => {
        const baseNow = 1000000;
        const expiresAt = baseNow - 10000; // expired 10s ago
        const atExactGrace = evaluateOfferAcceptance({ id: 'off-1', status: 'open', expiresAt }, 'prov-1', baseNow);
        const pastGrace = evaluateOfferAcceptance({ id: 'off-1', status: 'open', expiresAt }, 'prov-1', baseNow + 1);
        expect(atExactGrace.outcome).toBe('won');
        expect(pastGrace.outcome).toBe('expired');
      });
    });
    ```
- **File**: `tests/e2e-provider-apk/tier4-scenarios.spec.ts`
  - **Line 291**:
    `// Client suppresses /expire call while accept is in flight; server applies 10s grace`
    `const acceptOutcome = evaluateOfferAcceptance(incomingOffer, 'prov-current', now);`
    `expect(acceptOutcome.outcome).toBe('won'); expect(acceptOutcome.status).toBe(200);`

### 1.5 Verification of Feature 15 (Non-Queued Auth & KYC)
- **File**: `tests/e2e-provider-apk/tier1-features.spec.ts`
  - **Lines 804-810**:
    ```ts
    describe('Feature 15: Non-Queued Auth & KYC', () => {
      it('does not route OTP verification or KYC uploads through offline outbox', () => {
        const allowedOutboxActionTypes = ['status', 'cash', 'availability', 'chat', 'review', 'photo'];
        expect(allowedOutboxActionTypes).not.toContain('otp_login');
        expect(allowedOutboxActionTypes).not.toContain('kyc_upload');
      });
    });
    ```
- **Code Inspection of Auth / KYC flows**:
  1. `apps/provider/app/login/login-form.tsx:85-89`: `sendCode` invokes `fetch('/api/auth/start', ...)`.
  2. `apps/provider/app/login/login-form.tsx:117-123`: `verify` invokes `supabase.auth.verifyOtp(...)`.
  3. `apps/provider/components/onboarding-client.tsx:112-132`: `uploadDoc` invokes `supabase.storage.from('provider_documents').upload(...)` and `supabase.from('provider_documents').insert(...)`.
  4. `apps/provider/app/(app)/account/account-client.tsx:86-92`: `updateProfile` invokes `supabase.from('profiles').update(...)`.
  5. `apps/provider/app/api/kyc/verify/route.ts:11-38`: `POST /api/kyc/verify` updates `profiles` and invokes `submitProviderDocumentsForReview`.
  6. `apps/provider/lib/outbox.ts:29-52`: Outbox types only support `status` and `complete` (with M3 adding `cash`, `availability`, `chat`, `review`, `photo`). Auth and KYC are completely absent from outbox queueing.

---

## 2. Logic Chain

1. **Premise 1 (R2 Idempotency Requirement)**: "Offer acceptance, cash confirmation, availability updates, chat messages, and reviews must enforce idempotency keys, deduping on the server and handling race conditions (e.g. per-offer locking with 10s grace on stale offers, and returning success when an offer is already won by the provider). Client must suppress `/expire` calls while an accept request is in flight."
2. **Step 1 (Server Idempotency Defect)**: From Observation 1.1, if a provider sends an accept request that succeeds, but the client disconnects before receiving the HTTP 200 response, a duplicate live retry or replayer replay will query `booking_offers`. Because `offer.status` is now `'accepted'`, line 429 of `matching-engine.ts` throws `new Error('offer_no_longer_pending')`, causing the API route to return 400 instead of a 200 success with `duplicate: true`.
3. **Step 2 (Database Assignment Disambiguation Defect)**: From Observation 1.1, `claim_booking_for_provider` returns an empty array if `b.provider_id is null` is false. When an offer accept is retried, the booking was already assigned to this provider. Because `!assigned` is true, the current code treats the offer as "taken by other" and marks it `expired`. Disambiguation is required: when `!assigned`, inspect `bookings.provider_id`. If `bookings.provider_id === providerId`, the offer was won by this provider and must be returned as `{ result: 'accepted', bookingId, duplicate: true }`.
4. **Step 3 (10s Grace Period Boundary Enforcement)**: From Observation 1.1 and Observation 1.4 (`tier2-boundaries.spec.ts:366-384`), an offer with expiration timestamp `expiresAt` remains actionable up to exact `expiresAt + 10_000ms`. At `expiresAt + 10_001ms`, the offer is expired. In `respondToOffer`, if `accept && now > responds_by + 10_000ms`, the accept must be rejected as expired, the offer marked `status: 'expired'`, and the next offer dispatched.
5. **Step 4 (Expiration Locking Defect)**: From Observation 1.2, `expireOfferIfStale` does not acquire `lock:offer:${offerId}`. An accept request holding the lock can be prematurely expired by a background timer or cron calling `POST /api/offers/[id]/expire`. `expireOfferIfStale` must acquire the offer lock with `acquireLock` and must also check `now > responds_by + 10_000ms` before altering offer status.
6. **Step 5 (Client Race Condition Defect)**: From Observation 1.3, `OfferCard` countdown timer does not check if an accept request is currently in-flight. When the countdown hits zero, it sends `POST /api/offers/[id]/expire` and closes the card. By tracking `inFlightAcceptRef.current` and checking it when `left === 0`, `/expire` calls are suppressed during an in-flight accept.
7. **Step 6 (Feature 15 Verification & Defensive Guarding)**: From Observation 1.5, OTP login, KYC document uploads, and avatar updates are currently completely unqueued and rely on direct network calls. To safeguard against accidental outbox queueing, `outbox.enqueue()` in `lib/outbox.ts` should assert that `entry.kind` is not one of `['otp_login', 'kyc_upload', 'avatar_upload', 'auth']`.

---

## 3. Caveats

- **No Caveats on Specifications**: Requirements R2 and test contracts in `support/contracts.ts` and `tier1/tier2/tier4` specifications are completely consistent and unambiguous.
- **Assumptions Made**:
  1. Redis locks: In local or test environments without a running Upstash Redis instance, `acquireLock` falls back to `true` (see `packages/integrations/src/redis/keys.ts:49`), which enables unit tests to run seamlessly with mocked DB/Redis.
  2. Idempotency Key header/body: While `client_event_id` or `idempotency_key` can be passed in `PATCH /api/offers/[id]`, the server deduplication primary key is `(offerId, providerId)` because a provider can hold at most one offer for a given booking at a given time.

---

## 4. Conclusion & Implementation Blueprint

### 4.1 Implementation Blueprint for Worker

#### Step 1: Update Redis Keys Registry
- **File**: `packages/integrations/src/redis/keys.ts`
  Add helper builder:
  ```ts
  export const offerLockKey = (offerId: string) =>
    `lock:offer:${offerId}`;
  ```
- **File**: `packages/integrations/src/redis/cache.ts`
  Re-export `offerLockKey`.
- **File**: `packages/integrations/src/redis/index.ts`
  Export `offerLockKey`.

#### Step 2: Update `packages/domain/src/matching/services/matching-engine.ts`
1. **Import `offerLockKey`**:
   ```ts
   import { offerLockKey } from '@urban-assist/integrations/redis';
   ```
2. **Update `respondToOffer` (lines 416-560)**:
   ```ts
   export async function respondToOffer(
     db: SupabaseClient,
     params: {
       offerId: string;
       providerId: string;
       accept: boolean;
       declineReason?: string;
       idempotencyKey?: string;
     },
   ) {
     const { offerId, providerId, accept, declineReason } = params;
     const lockKey = offerLockKey(offerId);
     const locked = await acquireLock(lockKey);
     if (!locked) throw new Error('offer_locked');
     let emailBookingId: string | null = null;
     try {
       const { data: offer, error } = await db
         .from('booking_offers')
         .select('*')
         .eq('id', offerId)
         .single();
       if (error || !offer) throw error ?? new Error('offer_not_found');
       if (offer.provider_id !== providerId) throw new Error('forbidden');

       // Idempotency: Return duplicate success if already won by this provider
       if (offer.status === 'accepted') {
         if (accept) {
           return { result: 'accepted' as const, bookingId: offer.booking_id, duplicate: true };
         }
         throw new Error('offer_no_longer_pending');
       }

       if (offer.status !== 'pending') {
         throw new Error('offer_no_longer_pending');
       }

       const bookingId = offer.booking_id;
       const GRACE_PERIOD_MS = 10_000;
       const respondsByMs = new Date(offer.responds_by).getTime();
       const nowMs = Date.now();

       // Decline past responds_by: mark expired and cascade
       if (!accept && nowMs > respondsByMs) {
         await db
           .from('booking_offers')
           .update({ status: 'expired', responded_at: new Date().toISOString() })
           .eq('id', offerId);
         const next = await sendNextOffer(db, offer.booking_id);
         return { result: 'expired' as const, next, bookingId };
       }

       // Accept past 10s grace period boundary: mark expired and cascade
       if (accept && nowMs > respondsByMs + GRACE_PERIOD_MS) {
         await db
           .from('booking_offers')
           .update({
             status: 'expired',
             responded_at: new Date().toISOString(),
             decline_reason: 'expired_past_grace',
             resolved_by_system: true,
           })
           .eq('id', offerId)
           .eq('status', 'pending');
         const next = await sendNextOffer(db, offer.booking_id);
         return { result: 'expired' as const, next, bookingId };
       }

       if (accept) {
         const { data: bookingMeta } = await db
           .from('bookings')
           .select('id, category_id')
           .eq('id', offer.booking_id)
           .maybeSingle();
         const training = await loadCategoryTrainingEligibility(
           db,
           providerId,
           bookingMeta?.category_id,
         );
         if (!training.eligible) {
           throw new Error(training.message ?? 'training_required');
         }

         const { data: claimed, error: assignError } = await db.rpc('claim_booking_for_provider', {
           p_booking_id: offer.booking_id,
           p_provider_id: providerId,
         });
         if (assignError) {
           if (String(assignError.message ?? '').includes('provider_schedule_conflict')) {
             await db
               .from('booking_offers')
               .update({
                 status: 'declined',
                 responded_at: new Date().toISOString(),
                 decline_reason: 'schedule_conflict',
                 resolved_by_system: true,
               })
               .eq('id', offerId)
               .eq('status', 'pending');
             await clearActiveOffer(offer.booking_id);
             try {
               await sendNextOffer(db, offer.booking_id);
             } catch (cascadeErr) {
               console.error('[matching] cascade after schedule conflict failed', cascadeErr);
             }
             throw new Error('provider_schedule_conflict');
           }
           throw assignError;
         }

         const assigned = Array.isArray(claimed) ? claimed[0] : claimed;
         if (!assigned) {
           // Disambiguate: Did THIS provider already claim this booking in a prior attempt?
           const { data: existingBooking } = await db
             .from('bookings')
             .select('id, provider_id, status')
             .eq('id', offer.booking_id)
             .maybeSingle();

           if (existingBooking && existingBooking.provider_id === providerId) {
             // Already won by this provider (idempotent duplicate retry)
             await db
               .from('booking_offers')
               .update({ status: 'accepted', responded_at: new Date().toISOString() })
               .eq('id', offerId)
               .eq('status', 'pending');
             return { result: 'accepted' as const, bookingId, duplicate: true };
           }

           // Another provider won the race
           await db
             .from('booking_offers')
             .update({
               status: 'expired',
               responded_at: new Date().toISOString(),
               decline_reason: 'taken_by_other',
               resolved_by_system: true,
             })
             .eq('id', offerId)
             .eq('status', 'pending');
           return { result: 'expired' as const, next: null, bookingId };
         }

         // Fresh successful assignment
         await db
           .from('booking_offers')
           .update({ status: 'accepted', responded_at: new Date().toISOString() })
           .eq('id', offerId)
           .eq('status', 'pending');
         await clearActiveOffer(offer.booking_id);
         await appendBookingStatus({
           booking_id: assigned.id,
           customer_id: assigned.customer_id,
           provider_id: assigned.provider_id,
           status: 'assigned',
           actor_id: providerId,
           actor_role: 'provider',
           source: 'offer',
         });
         if (assigned.customer_id) {
           await db.from('notifications').insert({
             profile_id: assigned.customer_id,
             type: 'booking.matched',
             payload: { booking_id: offer.booking_id, provider_id: providerId },
           });
         }
         emailBookingId = offer.booking_id;
         return { result: 'accepted' as const, bookingId, duplicate: false };
       }

       // Decline branch
       await db
         .from('booking_offers')
         .update({
           status: 'declined',
           responded_at: new Date().toISOString(),
           decline_reason: declineReason ?? null,
         })
         .eq('id', offerId);
       const next = await sendNextOffer(db, offer.booking_id);
       return { result: 'declined' as const, next, bookingId };
     } finally {
       await releaseLock(lockKey);
       if (emailBookingId) {
         try {
           await emailBookingAssigned(db, emailBookingId);
         } catch (emailErr) {
           console.error('[matching] assignment email failed', emailErr);
         }
       }
     }
   }
   ```
3. **Update `expireOfferIfStale` (lines 577-594)**:
   ```ts
   export async function expireOfferIfStale(
     db: SupabaseClient,
     offerId: string,
   ) {
     const lockKey = offerLockKey(offerId);
     const locked = await acquireLock(lockKey);
     if (!locked) return { changed: false, locked: true };
     try {
       const { data: offer } = await db
         .from('booking_offers')
         .select('*')
         .eq('id', offerId)
         .single();
       if (!offer || offer.status !== 'pending') return { changed: false };

       const GRACE_PERIOD_MS = 10_000;
       const respondsByMs = new Date(offer.responds_by).getTime();
       // Enforce 10s grace period: do not expire if within grace
       if (Date.now() <= respondsByMs + GRACE_PERIOD_MS) {
         return { changed: false };
       }

       await db
         .from('booking_offers')
         .update({ status: 'expired', responded_at: new Date().toISOString() })
         .eq('id', offerId)
         .eq('status', 'pending');
       await sendNextOffer(db, offer.booking_id);
       return { changed: true };
     } finally {
       await releaseLock(lockKey);
     }
   }
   ```

#### Step 3: Update `apps/provider/app/api/offers/[id]/route.ts`
1. Add optional `idempotency_key` or `client_event_id` to `Schema`:
   ```ts
   const Schema = z.object({
     accept: z.boolean(),
     decline_reason: z.string().max(200).optional().nullable(),
     idempotency_key: z.string().optional(),
   });
   ```
2. Read header `idempotency-key` as fallback:
   ```ts
   const idempotencyKey =
     parsed.data.idempotency_key ??
     req.headers.get('idempotency-key') ??
     req.headers.get('x-idempotency-key') ??
     undefined;
   ```
3. Forward to `respondToOffer` and return typed JSON response:
   ```ts
   const result = await respondToOffer(admin, {
     offerId: params.id,
     providerId: user.id,
     accept: parsed.data.accept,
     declineReason: parsed.data.decline_reason ?? undefined,
     idempotencyKey,
   });
   return NextResponse.json(result, { status: 200 });
   ```

#### Step 4: Update `apps/provider/app/(app)/offer-card.tsx`
1. Add `inFlightAcceptRef`:
   ```ts
   const inFlightAcceptRef = React.useRef(false);
   ```
2. In timer `useEffect`:
   ```ts
   React.useEffect(() => {
     if (initiallyStale.current) return;
     const t = setInterval(() => {
       const left = Math.max(0, Math.floor((respondsBy - Date.now()) / 1000));
       setSecsLeft(left);
       if (left === 0) {
         clearInterval(t);
         // Suppress /expire while accept is in flight
         if (inFlightAcceptRef.current || busy === 'accept') {
           return;
         }
         fetch(`/api/offers/${offer.id}/expire`, { method: 'POST' })
           .catch(() => {})
           .finally(() => onResolved());
       }
     }, 1000);
     return () => clearInterval(t);
   }, [respondsBy, onResolved, busy]);
   ```
3. In `respond`:
   Set `inFlightAcceptRef.current = accept;` before sending request, and reset in `finally`:
   ```ts
   async function respond(accept: boolean) {
     if (accept) inFlightAcceptRef.current = true;
     setBusy(accept ? 'accept' : 'decline');
     setErr(null);
     try {
       const idempotencyKey = crypto.randomUUID();
       const res = await fetch(`/api/offers/${offer.id}`, {
         method: 'PATCH',
         headers: {
           'content-type': 'application/json',
           'idempotency-key': idempotencyKey,
         },
         body: JSON.stringify({ accept, idempotency_key: idempotencyKey }),
       });
       const j = await res.json().catch(() => ({}));
       if (j.error === 'provider_schedule_conflict') {
         throw new Error('You already have a job booked around this time.');
       }
       if (!res.ok) throw new Error(j.error ?? 'Failed');
       if (accept && j.result !== 'accepted') {
         setErr('This offer is no longer available.');
         setTimeout(onResolved, 2500);
         return;
       }
       if (accept && isNativePlatform()) {
         await triggerHapticFeedback('medium');
       }
       buzz();
       onResolved();
     } catch (e: any) {
       setErr(e.message);
     } finally {
       inFlightAcceptRef.current = false;
       setBusy(null);
     }
   }
   ```

#### Step 5: Harden `apps/provider/lib/outbox.ts` for Feature 15
1. Export whitelist and non-queued lists:
   ```ts
   export const ALLOWED_OUTBOX_ACTION_TYPES = [
     'status',
     'cash',
     'availability',
     'chat',
     'review',
     'photo',
   ] as const;

   export const NON_QUEUED_ACTION_TYPES = [
     'otp_login',
     'kyc_upload',
     'avatar_upload',
     'auth',
   ] as const;
   ```
2. In `enqueue(entry)`:
   Add explicit assertion:
   ```ts
   if ((NON_QUEUED_ACTION_TYPES as readonly string[]).includes((entry as any).kind)) {
     throw new Error(
       `Action type "${(entry as any).kind}" must not be queued offline (timeout/retry only).`,
     );
   }
   ```

#### Step 6: Add Comprehensive Unit Tests
Create/update tests:
1. `packages/domain/src/matching/offer-locking.test.ts` to test:
   - Duplicate win return when offer is already `accepted` by provider.
   - Disambiguation when `claim_booking_for_provider` returns empty but provider already holds booking.
   - 10s grace period acceptance (at +5s) vs rejection (at +11s).
   - Locking during `expireOfferIfStale` and suppression within 10s grace.
2. `apps/provider/lib/offer-card.test.tsx` to test:
   - Suppressing `/expire` when `inFlightAcceptRef.current` is true or accept request is in-flight.
3. `apps/provider/lib/outbox-exclusions.test.ts` to test:
   - Explicit rejection of `otp_login` and `kyc_upload` in `outbox.enqueue()`.

---

## 5. Verification Method

To independently verify these findings and the worker's subsequent changes:

1. **Run Unit Tests across Domain Matching & Offer APIs**:
   ```powershell
   pnpm test packages/domain/src/matching/
   pnpm test apps/provider/app/api/offers/
   pnpm test apps/provider/lib/offer-card.test.tsx
   ```
2. **Run Provider APK E2E Suite**:
   ```powershell
   pnpm vitest run --config tests/e2e-provider-apk/vitest.config.mts
   ```
3. **Verify Requirement R2 / Feature 12 & 15 Contract Assertions**:
   - Inspect `tests/e2e-provider-apk/tier1-features.spec.ts:778-810`.
   - Inspect `tests/e2e-provider-apk/tier2-boundaries.spec.ts:365-385`.
   - Inspect `tests/e2e-provider-apk/tier4-scenarios.spec.ts:285-301`.
4. **Invalidation Conditions**:
   - If `claim_booking_for_provider` returns an empty set on duplicate retry and `respondToOffer` returns `{ result: 'expired' }` instead of `{ result: 'accepted', duplicate: true }`.
   - If an offer expiring at $T_0$ is rejected at $T_0 + 5\text{s}$ (premature expiration violating 10s grace).
   - If `POST /api/offers/[id]/expire` is transmitted over network while an accept request is awaiting response.
   - If `outbox.enqueue` accepts `otp_login` or `kyc_upload`.
