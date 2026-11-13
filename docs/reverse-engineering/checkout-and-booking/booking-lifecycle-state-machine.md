# Urban Company Booking Lifecycle & Post-Request State Machine

## 1. Executive Summary & Core Lifecycle

The service booking lifecycle in Urban Company (`com.urbanclap.urbanclap`) is a multi-stage distributed state machine. It manages customer intent from initial checkout order creation through automated provider allocation, in-home execution, proof of work verification, multi-stage handshakes, and final invoice closure.

Direct decompilation of `classes5.dex` (`BookingsStatusResponseModel.kt`, `PostRequestResponseBaseModel.kt`) and extracted strings from Hermes bytecode (`react_native_default.js`) confirm that Urban Company structures all booking workflows around **6 primary lifecycle states**:

1. `REQUESTED`
2. `CONFIRMED`
3. `RESCHEDULED`
4. `IN_PROGRESS`
5. `COMPLETED`
6. `CANCELLED`

Post-order customer engagement is governed by the **Booking Post Request (BPR)** engine (`bprScreenV2`, `/v2/delivery/bpr/`), which provides real-time location telemetry, visual proof of work stories, and mutual trust handshakes.

```
       +---------------------------------------------------------------+
       |                                                               |
       v                                                               |
+-------------+      Provider Match / Auto-Assign       +-----------+   |
|  REQUESTED  | --------------------------------------> | CONFIRMED |   |
+-------------+                                         +-----------+   |
       |                                                   |     ^      |
       | Cancel                                   Reschedule|     |      |
       |                                                   v     |      |
       |                                            +---------------+   |
       |                                            |  RESCHEDULED  |   |
       |                                            +---------------+   |
       |                                                   |            |
       |                                  Provider Arrives | Start OTP  |
       |                                                   v            |
       |                                            +---------------+   |
       |                                            |  IN_PROGRESS  | --+
       |                                            | (BPR Active)  | Cancel
       |                                            +---------------+ (Disallowed/
       |                                                   |          Fee Applied)
       |                                        Job Complete /        |
       |                                        Handshake & PoW       |
       |                                                   v          |
       |                                            +---------------+ |
       |                                            |   COMPLETED   | |
       |                                            +---------------+ |
       |                                                              |
       | Customer / System Timeout / Partner Cancel                   |
       v                                                              v
+-----------------------------------------------------------------------+
|                               CANCELLED                               |
|        (Refund Evaluation & Cancellation Fee Bottom Sheet)            |
+-----------------------------------------------------------------------+
```

---

## 2. Exhaustive 6-State Lifecycle Specification

### 2.1 State 1: `REQUESTED`
- **Definition**: The customer has completed checkout, selected an appointment slot, and committed payment (or chose Pay After Service). The order is registered on the backend, and automated partner matching algorithms (`Scotty / Supply Gateway`) are actively querying and scoring available technicians in the geofence.
- **Backend Model**: `BookingsStatusResponseData` (`key = "REQUESTED"`), `PostRequestResponseBaseModel`.
- **Active Endpoints**:
  - `/v2/marketplace/booking/isProviderAssigned`: Polled or pushed via WebSocket to determine when matching completes.
  - `/v2/marketplace/booking/getHomescreenRequestStateWidget`: Displays "Matching your professional..." banner on the home screen.
- **Allowed Transitions**:
  - -> `CONFIRMED`: Provider accepts lead or auto-dispatch engine binds partner.
  - -> `CANCELLED`: Customer cancels before match or system dispatch times out (no provider available).

### 2.2 State 2: `CONFIRMED`
- **Definition**: A verified service professional has been assigned to the booking. The partner's profile, photograph, vaccination status (`VaccinationInfo`), customer ratings, and contact masked calling (via Agora RTC SDK) become available to the customer.
- **Backend Model**: `ProviderData` (`name`, `rating`, `thumbnail`, `contactNumber`, `vaccinationDetails`).
- **Active Endpoints**:
  - `/v2/marketplace/booking/getBookingPageData`: Returns detailed partner profile and scheduled time window.
  - `/v2/marketplace/booking/getCancellationPolicyBottomSheetData`: Queries cancellation fee schedule based on hours remaining to slot.
- **Allowed Transitions**:
  - -> `RESCHEDULED`: Customer or provider requests time slot change.
  - -> `IN_PROGRESS`: Professional arrives at customer doorstep and initiates service.
  - -> `CANCELLED`: Cancelled by customer (subject to late cancellation policy) or emergency provider reassignment failure.

### 2.3 State 3: `RESCHEDULED`
- **Definition**: The booking appointment has been moved to a new date/time slot window.
- **Trigger**: Customer taps "Reschedule" on BPR card or partner requests customer delay agreement (`customer_confirmed_delay`).
- **Backend Model**: `ScheduledBookingFlow.RESCHEDULE`, `openBPRScreenForRescheduledRequest`.
- **Active Endpoints**:
  - `/v2/marketplace/capacityOrionPL/customerFacing/getRescheduleSlotPage`: Returns valid future capacity slots.
  - `/v2/marketplace/booking/reschedule`: Commits new date/slot to booking draft.
- **Allowed Transitions**:
  - -> `CONFIRMED`: New slot locked, partner re-notified.
  - -> `CANCELLED`: Reschedule window exceeded or customer opts to cancel.

### 2.4 State 4: `IN_PROGRESS`
- **Definition**: The professional has reached the service location. The customer and partner perform the **Start-Job Handshake** (e.g. entering a 4-digit start OTP provided in the customer app). Service execution is underway.
- **Features Activated**:
  - Scope Inspection & Estimate Handshake (`ESTIMATE_HANDSHAKE`).
  - Real-time service timer and safety escalation buttons.
  - Before-service media capture (`VisualProofOfWorkStories`).
- **Active Endpoints**:
  - `/v2/delivery/bpr/getBookingPostRequestPage`: Loads the dynamic SDUI widget tree for active job tracking.
  - `/v2/delivery/basePriceClosure/handshake/getPostBookingHandshakeScreen`: Governs added parts and scope revisions.
  - `/v2/delivery/pauseJob/performHandshakeAction`: Pauses service if parts must be procured externally.
- **Allowed Transitions**:
  - -> `COMPLETED`: Professional executes end-of-job checklist, submits proof of work, and customer clears final invoice.
  - -> `CANCELLED`: Rare partial abort (e.g. hazardous conditions, severe dispute with trainer intervention).

### 2.5 State 5: `COMPLETED`
- **Definition**: Service delivery is 100% fulfilled. The professional has uploaded mandatory photographic proof of work, the customer has accepted the end-job checklist, final payment has settled, and feedback ratings are collected.
- **Backend Model**: `JOB_COMPLETED`, `Service completed`.
- **Active Endpoints**:
  - `/v2/delivery/ongoingLead/completeJobState`: Commits terminal state in delivery gateway.
  - `/v2/monet/customers/getPaymentSummary`: Settles post-service revisions, material charges, and tips.
  - `/v2/marketplace/booking/getCompletedBookingsForProject`: Archives to customer past bookings list.
- **Allowed Transitions**: Terminal state.

### 2.6 State 6: `CANCELLED`
- **Definition**: The booking was aborted before completion.
- **Cancellation Actors (`CancelledBy`)**:
  - `CUSTOMER`: Cancelled via app bottom sheet.
  - `PROVIDER`: Partner emergency cancellation (triggers automatic auto-reassignment attempt).
  - `SYSTEM`: Auto-cancellation due to no partner availability or payment auth failure.
- **Financial Settlement**: Evaluates dynamic cancellation fee tiers:
  - $> 4$ hours before slot: 100% free cancellation.
  - $< 2$ hours before slot: Flat cancellation fee deducted from refund or charged to wallet to compensate partner travel time.
- **Allowed Transitions**: Terminal state.

---

## 3. Post-Request (BPR) Engine Architecture

When an order is created, customer navigation transitions from the catalog container (`customerRequestJourney`) to the **Booking Post Request (BPR)** container:

```
Route: assets/config.json -> "provider_response/:requestID" -> bprScreenV2 (REACT_NATIVE)
Host Component: BPRScreen / BPRScreenV2 / useBPRScreenV2
Gateway: /v2/delivery/bpr/
```

### 3.1 Live Map Telemetry (`/v2/delivery/bpr/getMapUpdates`)
Once the partner sets status to "On the Way", BPR polls `/v2/delivery/bpr/getMapUpdates` or receives push location updates:
- Returns partner current latitude/longitude, route polyline, and estimated time of arrival (ETA in minutes).
- Renders an interactive map with technician avatar moving along the transit route.

### 3.2 Visual Proof of Work (PoW) Stories
To guarantee transparency in home services, Urban Company incorporates an authentic multimedia proof system:
- Model: `VisualProofOfWorkStories`, `ProofOfWorkScreen` (`/v2/delivery/bpr/proofOfWork/getProofOfWorkScreen`).
- Mechanism: Technicians must upload timestamped, geofenced photographs before starting and immediately after concluding work (e.g. clean air conditioner filters, repaired plumbing pipes).
- Customer Interface: Displayed as an Instagram-style story carousel (`BPR/OpenProofOfWorkStories`) allowing customers to inspect before/after comparisons before approving payment.

### 3.3 Multi-Stage Handshake Protocols

```
+---------------------------------------------------------------------------------+
|                               BPR HANDSHAKE ENGINE                              |
|                                                                                 |
| 1. START-JOB HANDSHAKE                                                          |
|    - Customer verifies partner identity; shares 4-digit start OTP.              |
|    - Validates technician presence within GPS geofence.                         |
|                                                                                 |
| 2. ESTIMATE / BASE PRICE CLOSURE (BPC) HANDSHAKE                                |
|    - Endpoint: /v2/marketplace/delivery/handshake/getEstimateForCustomer        |
|    - Triggered if technician identifies additional repairs or required parts.    |
|    - Displays itemized estimate breakdown bottom sheet.                         |
|    - Requires explicit customer digital approval before partner can proceed.    |
|                                                                                 |
| 3. PAUSE-JOB HANDSHAKE                                                          |
|    - Endpoint: /v2/delivery/pauseJob/performHandshakeAction                     |
|    - Used when technician must leave premises to purchase OEM parts.           |
|                                                                                 |
| 4. END-JOB HANDSHAKE CHECKLIST                                                  |
|    - Endpoint: /v2/delivery/basePriceClosure/handshake/performHandshakeAction   |
|    - Trigger: END_JOB_HANDSHAKE_CHECKLIST_BOTTOMSHEET                           |
|    - Customer reviews physical cleanup verification, appliance demo checklist.  |
|                                                                                 |
| 5. INVOICE HANDSHAKE                                                            |
|    - Endpoint: /v2/marketplace/delivery/handshake/getInvoiceForCustomerV2      |
|    - Final payable reconciliation including base package, added parts,          |
|      discounts, membership savings, and optional partner gratuity (tip).       |
+---------------------------------------------------------------------------------+
```

---

## 4. Complete Booking Transition Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant App as UC Mobile Client (BPR)
    participant Mkt as /v2/marketplace/booking/
    participant Deliv as /v2/delivery/bpr/
    actor Partner as Service Professional

    Customer->>App: Tap "Book Now" & Pay
    App->>Mkt: /v2/growth/customerJourney/createRequest
    Mkt-->>App: bookingId="BK_109283", status="REQUESTED"
    App-->>Customer: Show "Matching Professional" Animation

    Partner->>Mkt: Accept Lead
    Mkt->>Deliv: Bind partnerId="PRO_8821" to bookingId
    Mkt-->>App: Push Status "CONFIRMED" + Partner Details
    App-->>Customer: Display Partner Profile & Scheduled Slot

    Partner->>Deliv: Update Status "On The Way"
    loop Map Polling
        App->>Deliv: /v2/delivery/bpr/getMapUpdates
        Deliv-->>App: { lat: 28.53, lng: 77.21, eta: "12 mins" }
        App-->>Customer: Move Partner Icon on Map
    end

    Partner->>Customer: Arrives at Doorstep
    Customer->>Partner: Shares Start OTP
    Partner->>Deliv: Enter OTP -> Status "IN_PROGRESS"
    Deliv-->>App: Status "IN_PROGRESS"

    Partner->>Deliv: Upload Pre-Service Photos (PoW)
    Partner->>Deliv: Propose Extra Parts (Estimate Handshake)
    Deliv->>App: Trigger ESTIMATE_HANDSHAKE Bottom Sheet
    Customer->>App: Tap "Approve Extra Parts" (Rs. 450)
    App->>Deliv: performHandshakeAction(status="APPROVED")

    Partner->>Deliv: Complete Work + Upload Post-Service Photos
    Deliv->>App: Open END_JOB_HANDSHAKE_CHECKLIST
    Customer->>App: Confirm Checklist (Cleanup done, demo verified)
    
    Deliv->>App: Open INVOICE_HANDSHAKE
    Customer->>App: Pay Outstanding via UPI / Auto-Debit
    Deliv-->>App: Status "COMPLETED"
    App-->>Customer: Show "Service Completed" + Ratings Dialog
```

---

## 5. Architectural Implications for `urban-assist`

1. **State Machine Service (`BookingEngine`)**:
   Implement a strict state transition service enforcing immutable valid transitions (`REQUESTED` -> `CONFIRMED` -> `IN_PROGRESS` -> `COMPLETED`). Any invalid transition attempt (e.g. `REQUESTED` directly to `COMPLETED`) must be rejected with HTTP 409 Conflict.
2. **Post-Request Hub (`/bookings/[id]/track`)**:
   Implement a unified BPR view in Next.js with real-time Supabase channels streaming location coordinates, partner status changes, and handshake prompts.
3. **Mutual Handshake Audit Trail**:
   Store estimate revisions, proof of work images, and checklist signoffs in a dedicated `booking_handshakes` audit table to guarantee trust and dispute resolution.
