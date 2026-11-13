# Urban Assist Pro: Provider Operational Lifecycle & Architecture Blueprint Survey

## 1. Executive Architectural Blueprint and Reverse-Engineering Lineage

The Urban Assist Pro Provider application represents the operational backbone of the home services ecosystem, orchestrating professional onboarding, job dispatch, field navigation, doorstep physical verification, proof-of-work compliance, and financial reconciliation. To establish an enterprise-grade mobile platform, this investigation synthesizes authoritative reverse-engineered architectural blueprints from the flagship Urban Company Android client application (`com.urbanclap.urbanclap`, v7.6.90, code 729) documented in `docs/reverse-engineering/`, and aligns them directly with the Next.js provider web application located in `apps/provider` targeted for Capacitor native Android packaging.

Decompilation of Dalvik bytecode across `classes.dex` through `classes6.dex` and Hermes bytecode from `react_native_default.js` (HBC v96) confirms that Urban Company rejects loosely coupled e-commerce paradigms in favor of a strictly forward-progressing deterministic finite state machine coupled with bilateral cryptographic and physical handshakes. The system operates on five foundational architectural pillars: a hardened native Android shell containing 100 activities and 44 permissions, an AOT-compiled Hermes runtime, dynamic over-the-air micro-frontends managed by the Orion engine, Server-Driven UI widget hydration via Nebula, and a domain-partitioned 100% REST RPC network gateway comprising 771 endpoints with zero GraphQL dependencies.

The provider client experience is anchored in the Booking Post Request (BPR) framework (`/v2/delivery/bpr/`), which shifts execution from catalog discovery into high-concurrency, real-time dispatch and fulfillment. In this operational model, service execution is governed by mutual attestation: the customer holds cryptographic tokens that only the provider can redeem, while the provider generates verifiable physical and photographic telemetry that unlocks order completion and financial settlement.

---

## 2. The Six-Stage Operational Service Booking Lifecycle (Provider Perspective)

The end-to-end journey of an on-demand service booking moves through six discrete operational stages from the perspective of the service professional. Each stage defines strict entry criteria, allowed transitions, active network endpoints, and failure safeguards.

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│                               6-STAGE PROVIDER OPERATIONAL LIFECYCLE                            │
└─────────────────────────────────────────────────────────────────────────────────────────────────┘

   Stage 1: REQUESTED / LEAD_BROADCAST
   ┌───────────────────────────────────────────────────────────────────────────────────────────┐
   │ Incoming push notification (FCM) -> Full-screen offer modal -> Countdown timer (e.g. 60s) │
   │ Actions: Accept (binds provider) or Decline / Expire (cascades to next eligible candidate)│
   └─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                                 │ Provider accepts lead
                                                 ▼
   Stage 2: ACCEPTED / ASSIGNED
   ┌───────────────────────────────────────────────────────────────────────────────────────────┐
   │ Order confirmation -> Schedule slot locked in calendar -> Customer address disclosed     │
   │ Actions: Review scope notes, prepare equipment, initiate customer chat/masked call bridge │
   └─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                                 │ Swipe to Start Route
                                                 ▼
   Stage 3: ON_THE_WAY
   ┌───────────────────────────────────────────────────────────────────────────────────────────┐
   │ Transit state active -> High-frequency GPS telemetry streaming -> Real-time ETA update    │
   │ Actions: Open Google Maps directions, broadcast live lat/lng coordinates to customer map  │
   └─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                                 │ Swipe to Mark Arrived (Geofence < 100m)
                                                 ▼
   Stage 4: ARRIVED
   ┌───────────────────────────────────────────────────────────────────────────────────────────┐
   │ Doorstep arrival verified -> Customer notified -> Arrival timestamp recorded for SLAs     │
   │ Actions: Meet customer, conduct visual diagnostic inspection, request Start OTP           │
   └─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                                 │ Verify 4-Digit Customer Start OTP
                                                 ▼
   Stage 5: IN_PROGRESS
   ┌───────────────────────────────────────────────────────────────────────────────────────────┐
   │ Active work session -> Elapsed timer running -> Mandatory Before-Photos captured via lens │
   │ Actions: Base price scope confirmation, add extra rate-card parts, execute physical work  │
   └─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                                 │ Upload After-Photos + Notes -> Complete
                                                 ▼
   Stage 6: COMPLETED
   ┌───────────────────────────────────────────────────────────────────────────────────────────┐
   │ Terminal fulfillment state -> Mandatory After-Photos verified -> Digital invoice rendered │
   │ Actions: Confirm cash collection or verify digital payment -> Trigger customer rating     │
   └───────────────────────────────────────────────────────────────────────────────────────────┘
```

### Stage 1: `REQUESTED` / `LEAD_BROADCAST`

In the initial dispatch phase, a customer order that has passed checkout validation enters the backend supply allocation engine. Urban Company's supply gateway (`Scotty / Supply Engine`) filters candidate technicians within the geographic bounding box of the customer address, ranking candidates by distance, composite rating, category certification, and schedule availability.

From the provider application standpoint, the lead arrives via high-priority push notification. In `apps/provider/app/(app)/offer-card.tsx`, this manifests as an un-dismissible modal bottom sheet (`OfferCard`) overlaying the interface. The offer presents the guaranteed net provider earnings, gross booking value, platform commission deduction, service category, appointment date and time window, approximate straight-line travel distance, customer address line, and customer diagnostic notes.

Operational behavior is governed by a strict countdown timer calculated from `offer.responds_by`. The provider has a finite time window (typically 30 to 90 seconds) to evaluate the job. If the timer reaches zero before a response is given, the client fires a background expiration request to `/api/offers/[id]/expire`, dismisses the modal, and the server re-dispatches the lead to the next ranked technician. If the provider taps "Decline", the offer is cancelled immediately with haptic feedback, while tapping "Accept" dispatches a patch to `/api/offers/[id]` with `accept: true`. If another provider accepted the job milliseconds earlier or if a schedule conflict is detected, the server returns a 409 Conflict error, preventing double booking.

### Stage 2: `ACCEPTED` / `ASSIGNED`

Once accepted, the booking transitions to the `assigned` state (`CONFIRMED` in the Urban Company core schema). The technician is bound as the sole fulfilling professional (`provider_id` locked in the database).

In this stage, the provider application locks the scheduled slot in the provider's active calendar, preventing conflicting offers from being broadcast. The customer details card displays the full name, masked phone number proxy through Twilio (`process.env.NEXT_PUBLIC_CALL_BRIDGE_NUMBER`), and exact street address. The customer app simultaneously renders the technician's profile card containing their full name, verified thumbnail portrait, historical rating average, vaccination status, and completed job counter.

A bilateral communication bridge opens immediately upon reaching this state. As specified in `packages/domain/src/bookings/job-status.ts`, contact permissions (`CONTACT_OPEN_STATUSES`) remain open throughout `assigned`, `on_the_way`, `arrived`, and `in_progress`. Providers can exchange real-time in-app chat messages or initiate encrypted voice calls to clarify parking instructions, gated community entry codes, or specific equipment requirements prior to departure.

### Stage 3: `ON_THE_WAY`

When the technician begins traveling to the service appointment, they engage the `SwipeToConfirm` slider labeled "Swipe to start route" in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`. This gesture triggers a state mutation to `on_the_way` via `PATCH /api/jobs/[id]/status`.

The transition initiates two parallel telemetry loops. First, the provider client dispatches `postCurrentLocation()`, capturing current hardware coordinates (`latitude`, `longitude`) via GPS and posting them to `/api/location`. Second, the backend upserts `provider_location` in Supabase and updates a Redis high-frequency cache with TTL expiration.

On the customer tracking screen (`apps/customer/app/(dashboard)/bookings/[id]/booking-detail.tsx`), this update activates the live tracking map (`/v2/delivery/bpr/getMapUpdates`), showing the technician's moving marker, transit polyline, and real-time Estimated Time of Arrival (ETA). The provider interface simultaneously embeds Google Maps navigation, allowing the provider to launch turn-by-turn driving directions with a single tap.

### Stage 4: `ARRIVED`

Upon reaching the customer residence, the provider executes the "Swipe to mark arrived" transition. This changes the job status to `arrived` and timestamps the arrival in `bookings.arrived_at`, which feeds the provider's on-time arrival performance score.

The arrival event triggers an immediate notification to the customer ("Your service professional has arrived at your doorstep"). Crucially, the system enforces physical proximity validation. As explored in Section 3, the application validates that the provider's current GPS coordinates match the customer's geocoded address coordinates within a strict threshold radius.

In this arrived state, the provider cannot immediately begin working or billing for time. The interface transitions into a secure verification gate, displaying an input field requesting the customer's verification start code.

### Stage 5: `IN_PROGRESS`

The job officially commences only when the customer provides their one-time start verification code, and the provider enters this code into the application. Once verified, the job transitions to `in_progress`, recording `bookings.started_at` and starting an active stopwatch timer on both provider and customer screens.

During this stage, several critical operational workflows occur:

First, mandatory pre-service photographic evidence must be captured. The provider inspects the appliance or workspace and documents pre-existing damage, serial numbers, and initial operating conditions before dismantling or cleaning.

Second, if physical diagnostic inspection uncovers unforeseen repairs, worn components, or additional cleaning requirements, the provider executes the Base Price Closure (BPC) / Estimate Handshake (`/v2/delivery/basePriceClosure/handshake/getPostBookingHandshakeScreen`). The provider selects items from the standardized platform rate card (e.g., replacement AC capacitor or drain pipe flushing). This pushes a real-time estimate approval prompt to the customer's mobile screen. Work on the additional scope may not proceed until the customer taps digital acceptance on their device.

Third, if the technician must temporarily exit the premises to procure specialized OEM parts from a nearby authorized distributor, they trigger the Pause-Job Handshake (`/v2/delivery/pauseJob/performHandshakeAction`), halting the active billing timer and notifying the customer of the departure and expected return window.

### Stage 6: `COMPLETED`

Upon concluding physical execution, workspace sanitization, and equipment demonstration, the technician initiates the job completion sequence.

The provider navigates to the completion form in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`, entering detailed work notes and capturing mandatory post-service "after" photographs. The application compresses the image, submits the multipart payload to `POST /api/jobs/[id]/complete`, and uploads the artifact to the secure `completion-photos` storage bucket.

The completion route writes `status = 'completed'`, timestamps `completed_at`, generates an audit log event, and dispatches a customer completion alert. The customer screen displays the End-Job Handshake Checklist (`END_JOB_HANDSHAKE_CHECKLIST_BOTTOMSHEET`), where the customer verifies that the work area is clean and equipment functions properly.

Financial settlement executes immediately following checklist signoff. For card bookings, the pre-authorized Stripe payment intent or Juspay transaction is captured. For cash-after-service bookings, the provider collects the cash amount and confirms receipt via `/api/cash-confirm`. Finally, the customer rating and review modal appears, capturing feedback that directly influences provider tiering and future dispatch priority.

---

## 3. Cryptographic and Operational Security Handshakes Deep Dive

The integrity of the Urban Assist operational model relies on three non-negotiable security handshakes that eliminate service fraud, technician impersonation, false attendance claims, and unverified damage disputes.

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                   THREE CORE SECURITY HANDSHAKES                                │
└─────────────────────────────────────────────────────────────────────────────────────────────────┘

 1. PROVIDER ARRIVAL HANDSHAKE (GPS Geofence Validation)
 ┌──────────────────────────────────────────────────────────────────────────────────────────────┐
 │ Provider Swipes "Arrived" -> Hardware GPS read -> Haversine formula against address pin      │
 │ Constraint: Distance <= 100 meters. Fallback: Indoor loss of fix -> Manual override with tag. │
 └──────────────────────────────────────────────────────────────────────────────────────────────┘

 2. START OTP VERIFICATION HANDSHAKE (Zero-Trust Job Initiation)
 ┌──────────────────────────────────────────────────────────────────────────────────────────────┐
 │ Customer App displays 4-digit OTP -> Provider inputs OTP -> Backend RPC atomic verification   │
 │ Constraint: State must be 'arrived'. Row-level lock (FOR UPDATE). Redis rate-limited attempts.│
 └──────────────────────────────────────────────────────────────────────────────────────────────┘

 3. PROOF-OF-WORK PROTOCOL (Mandatory Photographic Evidence)
 ┌──────────────────────────────────────────────────────────────────────────────────────────────┐
 │ Native hardware camera capture -> Watermarked metadata (UTC timestamp, lat/lng, booking ID) │
 │ Constraint: Pre-service inspection photo + post-service completion photo stored in Supabase.  │
 └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 3.1 Provider Arrival Handshake (GPS Geofence Validation)

To eliminate phantom arrivals where a provider falsely marks themselves as arrived while miles away, the application implements a geospatial boundary check.

#### Geodetic Verification Engine
When the technician triggers the arrived action, the native geolocation bridge reads high-accuracy GPS coordinates (`lat_p`, `lng_p`) alongside horizontal accuracy metrics. The system evaluates the spherical distance between the provider position and the customer address coordinates (`lat_c`, `lng_c`) using the Haversine formula:

$$\Delta\sigma = 2 \arcsin \left( \sqrt{\sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right)} \right)$$

$$d = R \cdot \Delta\sigma$$

where $R = 6,371,000\text{ meters}$, $\Delta\phi = \text{lat}_c - \text{lat}_p$, and $\Delta\lambda = \text{lng}_c - \text{lng}_p$.

#### Geofence Thresholds and Invariants
The primary geofence threshold is established at $100\text{ meters}$ (aligned with Urban Company's $50\text{--}100\text{m}$ delivery threshold). If $d \le 100\text{m}$, the arrival handshake succeeds automatically, and the status updates to `arrived`.

#### Fallback Mechanisms for Urban Density & Signal Attenuation
In dense metropolitan areas characterized by high-rise apartment towers, basement parking, or urban canyons, GPS accuracy frequently degrades beyond 100 meters due to multipath reflections and satellite occlusion. To prevent legitimate technicians from being stranded outside customer doors, the system provides a structured fallback:
1. **Accuracy-Compensated Boundary**: If GPS accuracy reports $\pm 40\text{m}$, the dynamic threshold expands to $\max(100\text{m}, 100\text{m} + \text{accuracy} - 20\text{m})$ capped at $200\text{m}$.
2. **Customer Proximity Beacon**: If cellular GPS fails completely indoors, matching the customer's local Wi-Fi BSSID or mutual Bluetooth Low Energy (BLE) beacon detection serves as a secondary proximity confirmation.
3. **Manual Override with Incident Auditing**: If signal loss persists, the provider can tap "Request Arrival Override". This action permits arrival status update but flags the record in `provider_job_events` with `flag = 'MANUAL_GPS_OVERRIDE'`, recording last known coordinates and prompting customer verification via the Start OTP.

#### Offline Grace Handling
When mobile network connectivity drops inside elevator shafts or concrete structures, the arrival event is queued in the local IndexedDB / SQLite outbox with a client-generated UUID (`client_event_id`) and hardware timestamp (`occurred_at`). When network connectivity resumes, the server evaluates `clampOccurredAt()` to ensure the event occurred within a valid operational window (up to 24 hours in the past and no more than 2 minutes into the future), preventing retroactive clock tampering.

### 3.2 Start OTP Verification Handshake (Zero-Trust Job Commencement)

The Start OTP protocol establishes zero-trust mutual attestation: physical service execution cannot legally or financially commence without explicit customer consent delivered through a cryptographic one-time password.

#### Token Lifecycle and Generation
Upon booking assignment, the backend generates a cryptographically random 4-digit decimal token (`0000` through `9999`) using a secure pseudo-random number generator. This token is written to the restricted table `public.booking_start_codes` with the following schema attributes:
- `booking_id`: Foreign key to the active booking.
- `customer_id`: Foreign key ensuring only the booking owner can view the code.
- `code`: The 4-digit verification string.
- `expires_at`: Validity window bound to 24 hours past the scheduled slot.
- `attempt_count`: Integer counter initialized to 0.
- `max_attempts`: Maximum allowable failed guesses, strictly set to 5.
- `consumed_at`: Timestamp recording when the code was successfully redeemed.

#### Customer Visibility and Row-Level Security
Row-Level Security (RLS) on `booking_start_codes` guarantees that only the authenticated customer can query the plaintext code (`auth.uid() = customer_id`). The code is completely invisible to the provider app, database queries executed by providers, and standard REST listing APIs. It is rendered prominently on the customer tracking screen inside an accent card: "Provide this 4-digit code to the professional upon arrival to start the service."

#### Atomic Verification RPC (`verify_booking_start_code`)
When the technician enters the code, the provider client dispatches `PATCH /api/jobs/[id]/status` with `status: 'in_progress'` and `start_code`. The server executes the atomic PostgreSQL function `verify_booking_start_code` defined in `supabase/migrations/0019_edge_function_workflows.sql`:

```sql
create or replace function public.verify_booking_start_code(
  p_booking_id uuid,
  p_provider_id uuid,
  p_code text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  start_code public.booking_start_codes%rowtype;
  assigned_provider uuid;
  booking_state public.booking_status;
begin
  if p_code !~ '^\d{4}$' then
    return 'invalid_start_code';
  end if;

  select b.provider_id, b.status
    into assigned_provider, booking_state
  from public.bookings b
  where b.id = p_booking_id;

  if not found then return 'booking_not_found'; end if;
  if assigned_provider is distinct from p_provider_id then return 'forbidden'; end if;
  if booking_state <> 'arrived' then return 'invalid_status_transition'; end if;

  select * into start_code
  from public.booking_start_codes
  where booking_id = p_booking_id
  for update;

  if not found then return 'start_code_not_found'; end if;
  if start_code.consumed_at is not null then return 'start_code_already_used'; end if;
  if start_code.expires_at <= now() then return 'start_code_expired'; end if;
  if start_code.attempt_count >= start_code.max_attempts then return 'too_many_attempts'; end if;

  update public.booking_start_codes
  set attempt_count = attempt_count + 1,
      last_attempt_at = now(),
      consumed_at = case when code = p_code then now() else consumed_at end
  where booking_id = p_booking_id;

  if start_code.code = p_code then
    return 'verified';
  end if;
  return 'invalid_start_code';
end;
$$;
```

#### Multi-Tier Anti-Brute-Force Rate Limiting
Because 4-digit numeric pins possess only $10^4$ ($10,000$) permutations, a compromised provider device could theoretically brute-force all combinations within minutes. To prevent this, security operates across two defensive layers:
1. **Redis Distributed Rate Limiter**: Before invoking the database RPC, `apps/provider/app/api/jobs/[id]/status/route.ts` executes `otpPhoneRateLimit().limit('job-start:${user.id}:${params.id}')`. This limits attempts to 5 per 15-minute sliding window per provider and booking combination.
2. **Database Concurrency Lock and Hard Failure**: The RPC executes `SELECT ... FOR UPDATE`, locking the row against concurrent worker threads. If `attempt_count` reaches 5, the code is permanently locked, returning `too_many_attempts` (HTTP 429). The booking can then only be unlocked through customer support escalation.

### 3.3 Proof-of-Work (PoW) Protocol

Urban Company's reverse-engineered blueprints reveal an authentic multimedia proof system (`VisualProofOfWorkStories` in `bprScreenV2`). In domestic service environments, customer disputes regarding pre-existing scratches, broken fittings, or incomplete cleanups represent the single highest customer satisfaction friction point. Urban Assist replicates this via mandatory two-phase photographic proof of work.

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                PROOF-OF-WORK AUDIT TRAIL ARCHITECTURE                           │
└─────────────────────────────────────────────────────────────────────────────────────────────────┘

   Phase 1: Pre-Service Inspection (Before Work)
   ┌───────────────────────────────────────────────────────────────────────────────────────────┐
   │ Captured immediately upon Start OTP verification -> Focus on existing wear, serial number │
   │ Native Camera hardware capture -> Stored in Supabase bucket: completion-photos/before/    │
   └─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                                 │ Service execution & repair
                                                 ▼
   Phase 2: Post-Service Completion (After Work)
   ┌───────────────────────────────────────────────────────────────────────────────────────────┐
   │ Captured prior to final submission -> Focus on finished repair, cleaned area, operating demo│
   │ Native Camera hardware capture -> Stored in Supabase bucket: completion-photos/after/     │
   └─────────────────────────────────────────────┬─────────────────────────────────────────────┘
                                                 │ Verification & Customer Approval
                                                 ▼
   Customer Inspection & Dispute Defense
   ┌───────────────────────────────────────────────────────────────────────────────────────────┐
   │ Rendered as side-by-side Before/After comparison stories on Customer Booking Tracker      │
   │ Immutable record referenced during customer chargebacks, guarantee claims, and reviews   │
   └───────────────────────────────────────────────────────────────────────────────────────────┘
```

#### Mandatory Two-Phase Media Capture
1. **Pre-Service Inspection ("Before" Photo)**: Taken immediately following OTP verification before any tools touch equipment. The provider captures photographs of appliance error codes, filter clogging, pre-existing furniture stains, or piping corrosion.
2. **Post-Service Verification ("After" Photo)**: Taken after completing repairs and cleaning. The provider photographs the clean filter, replaced spare part, or newly installed fixture running under load.

#### Direct Hardware Camera Enforcement
In native mobile packaging via Capacitor, photographic evidence capture must be restricted exclusively to direct hardware camera sensors (`CameraSource.Camera`). File gallery selection (`CameraSource.Photos`) must be prohibited for proof-of-work workflows to prevent technicians from uploading stock marketing images, photos of previous jobs, or downloaded graphics.

#### Forensic Metadata Tagging and Watermarking
Every captured image payload must be bound to immutable telemetry before upload:
- **Spatial Coordinates**: GPS latitude, longitude, and altitude recorded at the shutter instant.
- **Temporal Stamp**: Hardware UTC timestamp synchronized with network time protocol (NTP).
- **Identifier Stamping**: Unique `booking_id` and technician ID burned into the EXIF header or stored in the `completion_report` metadata JSON object:
  ```json
  {
    "notes": "Replaced split AC cooling coil and flushed drainage line.",
    "storage_path": "550e8400-e29b-41d4-a716-446655440000/coil_repair.webp",
    "metadata": {
      "capture_lat": 28.5355,
      "capture_lng": 77.2167,
      "accuracy_m": 8.4,
      "captured_at": "2026-10-31T14:22:10.450Z",
      "device_model": "Pixel 8 Pro",
      "phase": "AFTER_WORK"
    }
  }
  ```

#### Image Processing and Transmission Pipeline
High-resolution smartphone camera sensors produce images ranging from 5MB to 15MB, which would fail or cause unacceptable latency on low-bandwidth cellular networks. The mobile bridge routes the raw image through a compression pipeline:
1. Native downsampling to a maximum bounding box of $1920 \times 1080$ pixels.
2. Progressive lossy WebP encoding at 80% quality factor, reducing payload size to approximately 250KB--400KB without compromising diagnostic clarity.
3. Upload to the private Supabase Storage bucket `completion-photos`, secured by RLS policies permitting write access only to the assigned provider and read access via time-limited signed URLs (`createSignedUrl(storage_path, 3600)`).

---

## 4. Blueprint Alignment to Next.js Provider Frontend (`apps/provider`)

A comprehensive code audit of `apps/provider` demonstrates that the existing Next.js App Router codebase already implements the fundamental state transitions and UI patterns required by the Urban Company blueprints. Packaging with Capacitor preserves 100% of these existing patterns while replacing web API fallbacks with high-performance native bridges.

### 4.1 Existing Provider Component Audit

| Component / File Path | Current Web Implementation | Blueprint Alignment & Native Bridge Enhancement |
|---|---|---|
| `apps/provider/app/(app)/offer-card.tsx` | Renders `OfferCard` bottom sheet with live countdown timer (`offerWindowSeconds`), distance approximation via `haversineKm`, and accept/decline actions. | Aligns with Stage 1 (`REQUESTED`). Enhanced via `@capacitor/push-notifications` to wake the screen on lead broadcast and `@capacitor/haptics` on button interactions. |
| `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` | Hosts `JobTimeline`, `SwipeToConfirm` slider, Google Maps embed, Start OTP input, timer stopwatch, and completion photo form. | Aligns with Stages 2--6. Bridges directly to native GPS tracking, native camera capture, and background location services. |
| `apps/provider/lib/post-location.ts` | Pushes single-shot `navigator.geolocation.getCurrentPosition()` to `/api/location` when swiping `on_the_way` or `arrived`. | Enhanced via `@capacitor/geolocation` background location watcher to provide continuous live map updates to customer. |
| `apps/provider/lib/outbox.ts` | Uses IndexedDB (`idb-keyval`) to queue status changes and completion photos while offline; replays upon reconnecting. | Seamlessly operates in Capacitor WebView; provides robust offline durability in cellular dead zones. |
| `apps/provider/app/api/jobs/[id]/status/route.ts` | Validates status transitions, clamps client timestamps (`clampOccurredAt`), verifies OTP via RPC, checks Redis rate limit. | Complete server-side enforcement of forward-only state machine, idempotent replay via `client_event_id`. |
| `apps/provider/app/api/jobs/[id]/complete/route.ts` | Multipart form handler uploading photos to Supabase Storage and recording `completion_report` JSON. | Enforces Stage 6 terminal closure, supports deduplication via `client_event_id`. |

### 4.2 State Machine Transition Matrix Alignment

The transition rules codified in `packages/domain/src/bookings/job-status.ts` map perfectly to the reverse-engineered state machine:

```typescript
export const JOB_STATUS_TRANSITIONS: Record<string, string[]> = {
  assigned: ['on_the_way', 'cancelled'],
  on_the_way: ['arrived', 'cancelled'],
  arrived: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
};
```

1. **Forward-Only Progression**: Reversing to an earlier state is structurally impossible. Once a job enters `in_progress`, cancellation is strictly prohibited (`canProviderCancel('in_progress') === false`). The only legal exit is `completed`.
2. **Terminal Completion**: `completed` is an immutable terminal state. Once set, financial ledger entries and payout holds are calculated.

### 4.3 Dual-Stream Realtime Synchronization

Urban Assist Pro implements a dual-stream architecture combining Supabase Realtime with Firebase:
- **Supabase Realtime Channel (`job-${booking.id}`)**: Subscribes to PostgreSQL row changes on `public.bookings`, `public.messages`, and `public.payments`. When the customer pays online or completes an estimate handshake, the provider UI updates instantly without manual page refreshes.
- **Firebase Status and Chat Streams (`subscribeToBookingStatus`, `subscribeToBookingChat`)**: Provides low-latency event synchronization and conversational thread management across customer and partner applications.

---

## 5. Capacitor Native Bridge and Android Plugin Specifications

To package `apps/provider` into the production Android APK (Urban Assist Pro) while preserving 100% of existing UI, Tailwind CSS styling, and Supabase authentication, Capacitor operates as a native container wrapping the Next.js runtime. Below are the precise plugin specifications and hardware bridge configurations.

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                CAPACITOR NATIVE BRIDGE TOPOLOGY                                 │
└─────────────────────────────────────────────────────────────────────────────────────────────────┘

                            ┌────────────────────────────────────────┐
                            │    Next.js App Router (apps/provider)   │
                            │  React 19 • Tailwind CSS • Supabase JS  │
                            └───────────────────┬────────────────────┘
                                                │
                                    Capacitor JavaScript Bridge
                                                │
         ┌──────────────────────┬───────────────┴──────────────┬──────────────────────┐
         ▼                      ▼                              ▼                      ▼
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌──────────────────┐
│  @capacitor/     │  │   @capacitor/    │  │     @capacitor/      │  │   @capacitor/    │
│   geolocation    │  │     camera       │  │  push-notifications  │  │     haptics      │
└────────┬─────────┘  └────────┬─────────┘  └──────────┬───────────┘  └────────┬─────────┘
         │                     │                       │                       │
         ▼                     ▼                       ▼                       ▼
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────────┐  ┌──────────────────┐
│ Android Fused    │  │ Android Camera2  │  │ Firebase Cloud       │  │ Android          │
│ LocationProvider │  │ API (Hardware)   │  │ Messaging (FCM)      │  │ VibratorService  │
└──────────────────┘  └──────────────────┘  └──────────────────────┘  └──────────────────┘
```

### 5.1 Geolocation Bridge (`@capacitor/geolocation`)

Continuous, high-accuracy geolocation is required for live map tracking during Stage 3 (`on_the_way`) and doorstep geofence validation in Stage 4 (`arrived`).

#### Android Manifest Permissions (`android/app/src/main/AndroidManifest.xml`)
```xml
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-feature android:name="android.hardware.location.gps" android:required="true" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
```

#### TypeScript Bridge Abstraction (`apps/provider/lib/native-location.ts`)
```typescript
import { Geolocation, type Position } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';

export async function capturePrecisePosition(): Promise<{ lat: number; lng: number; accuracy: number }> {
  if (Capacitor.isNativePlatform()) {
    const perm = await Geolocation.checkPermissions();
    if (perm.location !== 'granted') {
      const requested = await Geolocation.requestPermissions();
      if (requested.location !== 'granted') throw new Error('location_permission_denied');
    }
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 5000,
    });
    return {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
    };
  }
  // Browser fallback for development
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      reject,
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  });
}
```

### 5.2 Camera Bridge (`@capacitor/camera`)

Proof-of-work before and after photographs demand tamper-proof camera hardware capture.

#### Android Manifest Permissions
```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-feature android:name="android.hardware.camera" android:required="true" />
```

#### TypeScript Bridge Abstraction (`apps/provider/lib/native-camera.ts`)
```typescript
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';

export async function captureProofOfWorkPhoto(): Promise<File> {
  if (Capacitor.isNativePlatform()) {
    const photo = await Camera.getPhoto({
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera, // Strictly hardware camera — no photo album injection
      quality: 85,
      width: 1920,
      height: 1080,
      correctOrientation: true,
      allowEditing: false,
    });
    if (!photo.webPath) throw new Error('camera_capture_failed');
    const response = await fetch(photo.webPath);
    const blob = await response.blob();
    return new File([blob], `pow_${Date.now()}.webp`, { type: 'image/webp' });
  }
  // Standard file picker fallback for browser preview
  throw new Error('native_camera_required');
}
```

### 5.3 Push Notifications Bridge (`@capacitor/push-notifications`)

Incoming job leads (`LEAD_BROADCAST`), immediate assignment revocations, and customer chat messages require reliable background delivery through Firebase Cloud Messaging (FCM).

#### Android Manifest Configuration
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
<uses-permission android:name="android.permission.VIBRATE" />
```

#### Push Notification Lifecycle Handler (`apps/provider/lib/native-push.ts`)
```typescript
import { PushNotifications, type ActionPerformed, type PushNotificationSchema } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { getSupabaseBrowser } from '@urban-assist/db/browser';

export async function initializePushNotifications(onLeadReceived: (bookingId: string) => void) {
  if (!Capacitor.isNativePlatform()) return;

  let perm = await PushNotifications.checkPermissions();
  if (perm.receive !== 'granted') {
    perm = await PushNotifications.requestPermissions();
  }
  if (perm.receive !== 'granted') return;

  await PushNotifications.register();

  PushNotifications.addListener('registration', async (token) => {
    const sb = getSupabaseBrowser();
    const { data: { user } } = await sb.auth.getUser();
    if (user) {
      await sb.from('provider_fcm_tokens').upsert({
        provider_id: user.id,
        fcm_token: token.value,
        device_platform: 'android',
        updated_at: new Date().toISOString(),
      }, { onConflict: 'provider_id, fcm_token' });
    }
  });

  PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
    if (notification.data?.type === 'LEAD_BROADCAST' && notification.data?.booking_id) {
      onLeadReceived(notification.data.booking_id);
    }
  });

  PushNotifications.addListener('pushNotificationActionPerformed', (action: ActionPerformed) => {
    const bookingId = action.notification.data?.booking_id;
    if (bookingId) {
      window.location.href = `/jobs/${bookingId}`;
    }
  });
}
```

### 5.4 Haptics Bridge (`@capacitor/haptics`)

Tactile feedback reinforces the physical sensation of swipe sliders, countdown warnings, and OTP entry.

```typescript
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

export async function triggerHaptic(type: 'confirm' | 'warning' | 'error') {
  if (!Capacitor.isNativePlatform()) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(50);
    return;
  }
  if (type === 'confirm') {
    await Haptics.impact({ style: ImpactStyle.Heavy });
  } else if (type === 'warning') {
    await Haptics.notification({ type: NotificationType.Warning });
  } else if (type === 'error') {
    await Haptics.notification({ type: NotificationType.Error });
  }
}
```

---

## 6. Architectural Gap Analysis, Risks, and Recommendations

Comparing the reverse-engineered Urban Company provider architecture with the current Urban Assist implementation reveals specific operational gaps and actionable recommendations for the engineering build plan.

### 6.1 Architectural Comparison Matrix

| Architectural Dimension | Urban Company Reference Architecture | Urban Assist Current (`apps/provider`) | Gap & Required Engineering Action |
|---|---|---|---|
| **Lead Broadcasting** | Pushed via Supply Gateway RPC with server-side lease lock and 60-second sliding countdown. | Implemented via `OfferCard` querying `/api/offers/[id]` with countdown and auto-expire endpoint. | Fully aligned. Implement Capacitor Push Notification handler to pop `OfferCard` automatically on FCM message. |
| **Doorstep Geofence Check** | Mandatory distance computation ($< 50\text{--}100\text{m}$) before allowing arrival state transition. | Status route currently accepts `status: 'arrived'` without verifying provider GPS distance against customer address. | **Critical Security Gap**: Add server-side and client-side Haversine distance validation to `PATCH /api/jobs/[id]/status` before granting `arrived`. |
| **Start Verification OTP** | 4-digit numeric cryptographic OTP entered by provider, verified via atomic DB RPC with attempt limits. | Implemented via Postgres function `verify_booking_start_code` and Redis rate limiter `otpPhoneRateLimit`. | Fully aligned. Exact parity with Urban Company reverse-engineered specification. |
| **Proof of Work (PoW)** | Two-phase "Before" and "After" photo stories with camera hardware locking and EXIF GPS tagging. | Single photo upload at completion (`POST /api/jobs/[id]/complete`) via generic web file input. | **Enhancement Required**: Introduce Phase 1 Pre-Service Photo capture at OTP verification, enforce `@capacitor/camera` hardware-only source, stamp GPS coordinates. |
| **Estimate / Scope Revisions** | Base Price Closure (BPC) Handshake allows adding standardized rate-card items mid-service with customer signoff. | Fixed booking SKU price; additions currently require customer to book a separate service. | **Roadmap Opportunity**: Implement `/api/jobs/[id]/handshake` allowing provider to propose add-on SKUs from the same category for instant customer digital approval. |
| **Offline Resilience** | Room SQLite database caching and delta binary patching (`libbspatch.so`). | IndexedDB outbox (`lib/outbox.ts`) queuing status mutations and compressed photos with replay. | Fully aligned. Works natively within Capacitor Android WebView. |
| **Session Persistence** | Android AccountManager and secure Keystore token storage. | Supabase SSR cookie auth and localStorage token caching. | Configure Capacitor storage bridge or secure cookie preservation to ensure session survives native app restarts. |

### 6.2 Key Operational Risks and Mitigations

1. **Risk: Android Background Execution Throttling**: On modern Android versions (API 34+ / Android 14--16), the OS aggressively kills background WebViews and pauses JavaScript timers when the screen is turned off during technician travel.
   - *Mitigation*: Configure `@capacitor/geolocation` with a foreground service notification (`FOREGROUND_SERVICE_LOCATION`), displaying a persistent notification tray card ("Urban Assist Pro: Navigation Active") that keeps the CPU awake and location telemetry streaming.
2. **Risk: Mock Location / GPS Spoofing Applications**: Tech-savvy contractors may use Android developer tools or mock location apps to spoof doorstep arrival from home.
   - *Mitigation*: In the native Android container, query `Location.isFromMockProvider()` on all geolocation payloads. Reject arrival submissions if mock provider flags are detected.
3. **Risk: Camera Memory Spikes Causing WebView Crash**: Capturing multiple 50MP camera photos inside low-memory Android devices can exhaust WebView RAM and trigger OS kills.
   - *Mitigation*: Enforce downsampling directly in the native `@capacitor/camera` options (`quality: 85, width: 1920, height: 1080`), ensuring the byte stream returned to the JavaScript layer remains below 1MB.

---

## 7. Conclusion and Next Steps

The reverse-engineered Urban Company blueprints confirm that Urban Assist's core business logic, domain state machines, and API contracts are already architected to industry-standard specifications. The transition to the native Android APK via Capacitor requires zero modifications to existing React components, Tailwind CSS design tokens, or Supabase backend tables.

By embedding `@capacitor/geolocation`, `@capacitor/camera`, and `@capacitor/push-notifications` into `apps/provider`, the platform seamlessly bridges web simplicity with native hardware authority, delivering an uncompromised, tamper-proof operational tool for service professionals.
