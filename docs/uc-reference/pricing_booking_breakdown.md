# Urban Assist — Pricing, Booking & UK-Specific Financial Breakdown

## How Money Flows Through the System

```mermaid
flowchart TD
    SKU["SKU base price (pence)"] --> MOD["Region / time modifiers"]
    MOD --> NET["Net price (pence)"]
    NET --> PROMO["Apply promo code"]
    PROMO --> SUB["Subtotal = net − discount"]
    SUB --> VAT["+ VAT (20%)"]
    VAT --> TOTAL["Total (pence)"]
    TOTAL --> WALLET["− Wallet credit (optional)"]
    WALLET --> DUE["Amount due"]
    DUE -->|card| STRIPE["Stripe PaymentIntent (GBP)"]
    DUE -->|cash| CASH["Cash on completion"]
    STRIPE --> BOOKING["Booking created"]
    CASH --> BOOKING
    BOOKING --> MATCH["Provider matching"]
    MATCH --> COMPLETE["Job completed"]
    COMPLETE --> SPLIT["Commission split"]
    SPLIT --> PAYOUT["Stripe Connect transfer (GBP)"]
```

---

## 1. Price Resolution — Where the Number Comes From

**Source**: [pricing-service.ts](file:///c:/workspace/urban-assist/packages/domain/src/pricing/services/pricing-service.ts)

The platform uses **platform-managed pricing** — the price lives on the SKU (service catalog item), not on the provider. Providers choose *which* services they offer, not *what they charge*.

```
resolveServicePrice(service, sku)
├── If service has sku_id AND sku.min_price_pence exists → use SKU price
└── Else → fall back to provider_services.price_pence (legacy rows)
```

| Scenario | Price used | Why |
|---|---|---|
| Modern booking (has `sku_id`) | `service_skus.min_price_pence` | Platform-set rate |
| Legacy provider row (no `sku_id`) | `provider_services.price_pence` | Backward compat |
| Deleted SKU | Provider's stored price | Safety fallback, never £0 |
| No price anywhere | `0` | Returns 0, never NaN |

---

## 2. Regional & Time-of-Day Modifiers

**Source**: [pricing-modifiers.ts](file:///c:/workspace/urban-assist/packages/domain/src/pricing/services/pricing-modifiers.ts)

Admin-configured rules that adjust the base price by UK postcode area and/or time window.

### Modifier dimensions

| Dimension | How it matches | Example |
|---|---|---|
| **Postcode prefix** | UK postcode starts with prefix (case-insensitive, spaces stripped) | `SW1` matches `SW1A 1AA` |
| **Time window** | Hour 0–23 in **Europe/London** timezone | `17–21` = evening surcharge |
| **Category** | Service category UUID | Only applies to cleaning, etc. |

### How they stack

1. All active matching rules' `adjustment_percent` values are **summed**
2. The sum is **clamped** to `[−50%, +100%]`
3. Applied: `adjusted = round(base × (1 + capped%))`
4. If anything fails → **fail open** (charge base price, log the error)

**Example**: A booking at SW1A at 6pm with two matching rules (+10% postcode, +5% evening):
```
Base: £100.00 (10,000p) → +15% → £115.00 (11,500p)
```

---

## 3. The Quote — VAT & Discounts

**Source**: [pricing-service.ts `quote()`](file:///c:/workspace/urban-assist/packages/domain/src/pricing/services/pricing-service.ts#L35-L50)

```typescript
quote(net_pence: number, promo?: Promo | null): PriceQuote
```

The same function is called by both the **customer-facing quote API** and the **booking creation** — so the displayed price always matches what's charged.

### Calculation (all in pence)

| Step | Formula | Example (£100 service, 10% promo) |
|---|---|---|
| **Net price** | From `computeNetServicePrice` | 10,000p |
| **Discount** | Percent: `round(net × value / 100)` · Fixed: `min(value, net)` | 1,000p |
| **Subtotal** | `max(0, net − discount)` | 9,000p |
| **VAT** | `round(subtotal × 0.20)` | 1,800p |
| **Total** | `subtotal + vat` | 10,800p |

### UK VAT specifics

| Property | Value | Source |
|---|---|---|
| Rate | **20%** (UK standard) | [`constants.ts`](file:///c:/workspace/urban-assist/packages/utils/src/constants.ts#L5): `NEXT_PUBLIC_VAT_RATE ?? 0.2` |
| Display | `"VAT (20%)"` | [`price-summary.tsx`](file:///c:/workspace/urban-assist/packages/ui/src/price-summary.tsx#L12) |
| Rounding | `Math.round()` — whole pence, no fractions | Always integer |
| Receipts | `"VAT included · GBP"` | Footer on every price breakdown |
| Retention | 6 years after tax year end | [Privacy page](file:///c:/workspace/urban-assist/apps/customer/app/privacy/page.tsx#L116) |

---

## 4. The Booking — Full Flow

**Source**: [booking-service.ts `createBooking()`](file:///c:/workspace/urban-assist/packages/domain/src/bookings/services/booking-service.ts#L149-L330)

### Step-by-step

```mermaid
sequenceDiagram
    participant C as Customer
    participant API as API Route
    participant BS as BookingService
    participant DB as Supabase
    participant S as Stripe
    participant M as Matching Engine

    C->>API: POST /api/bookings
    API->>BS: createBooking(input)
    BS->>BS: Fail-fast if card + no Stripe key
    BS->>DB: Check customer not blocked
    BS->>BS: computeNetServicePrice()
    Note over BS: SKU price → modifiers → net
    BS->>DB: redeem_promo_code RPC (atomic)
    BS->>BS: quote(net, promo) → totals
    BS->>DB: INSERT booking (pending_match)
    BS->>DB: apply_wallet_credit RPC
    Note over BS: amountDue = total − wallet
    alt Card payment
        BS->>S: createBookingIntent(amountDue, GBP)
        BS->>DB: INSERT payment (pending)
    else Cash payment
        BS->>DB: INSERT payment (pending/succeeded)
    end
    BS->>M: sendNextOffer(booking_id)
    BS-->>C: { booking, clientSecret }
```

### What gets stored on the booking row

| Column | What it is | Example |
|---|---|---|
| `price_pence` | Subtotal (ex-VAT, after discount) | 9,000 |
| `vat_pence` | VAT amount | 1,800 |
| `total_pence` | What the customer pays | 10,800 |
| `payment_method` | `'card'` or `'cash'` | card |
| `promo_code_id` | FK to promotions table | uuid |
| `wallet_applied_pence` | Credit deducted from wallet | 500 |

### Booking statuses

```mermaid
stateDiagram-v2
    [*] --> pending_match: Customer books
    pending_match --> assigned: Provider accepts offer
    pending_match --> unmatched: All providers declined
    pending_match --> cancelled: Customer cancels
    unmatched --> pending_match: Customer retries
    unmatched --> cancelled: Customer cancels
    assigned --> on_the_way: Provider sets off
    assigned --> cancelled: Customer/provider cancels
    on_the_way --> arrived: Provider arrives
    arrived --> in_progress: Work begins
    in_progress --> completed: Work done
    in_progress --> cancelled: Provider cancels
    completed --> [*]
    cancelled --> [*]
```

---

## 5. Payment — UK-Specific Handling

**Source**: [Stripe client](file:///c:/workspace/urban-assist/packages/integrations/src/stripe/client.ts)

| Property | Value |
|---|---|
| **Currency** | `'gbp'` — hardcoded |
| **All amounts** | In **pence** (Stripe's smallest unit for GBP) |
| **Payment methods** | `automatic_payment_methods: { enabled: true }` (Dashboard-enabled UK methods; never hard-code `payment_method_types`). Checkout collects them via Stripe's Payment Element + Express Checkout Element (`apps/customer/lib/stripe-payment-ui.ts`, behind `NEXT_PUBLIC_PAYMENT_ELEMENT=1`; legacy Card Element is the fallback). Cash path untouched. |
| **Stripe API version** | `2026-07-29.dahlia` |
| **Idempotency** | Payout transfers use `urban-assist:booking:{id}:payout:v1` |

### Payment methods available

| Method | Flow | When charged |
|---|---|---|
| **Card / wallet** | Stripe PaymentIntent → customer confirms in-app (Payment Element, or Express Checkout wallets with redirect return to the booking tracking page) | Before booking dispatched |
| **Cash** | Provider collects after service | After completion |

---

## 6. Cancellation & Refund Policy

**Source**: [booking-service.ts `cancelBooking()`](file:///c:/workspace/urban-assist/packages/domain/src/bookings/services/booking-service.ts#L436-L520)

### When can a customer cancel?

| Status | Cancellable? |
|---|---|
| `pending_match` | ✅ Free, full refund |
| `unmatched` | ✅ Free, full refund |
| `assigned` | ✅ Free, full refund |
| `on_the_way` | ❌ Contact support |
| `arrived` / `in_progress` | ❌ Contact support |
| `completed` | ❌ Already done |

### Refund logic (card payments)

```
If cancellation > 24h before scheduled time:
    → Full refund (no fee)

If cancellation ≤ 24h before scheduled time:
    → Refund amount = payment − £10.00 fee (1,000 pence)
    → If fee ≥ payment amount → no refund (fee absorbs it)
```

> [!NOTE]
> The [`CANCELLATION_POLICY`](file:///c:/workspace/urban-assist/packages/utils/src/constants.ts#L30-L31) constant says "Free to cancel any time before your professional sets off. Card payments are refunded in full." — but the code in `cancelBooking()` also implements a £10 within-24-hours fee. This discrepancy is noted in the codebase comments.

---

## 7. Provider Earnings & Commission

**Source**: [provider-data.ts](file:///c:/workspace/urban-assist/apps/provider/lib/provider-data.ts#L142-L189)

### Commission model

| Component | Detail |
|---|---|
| **Basis** | `commission_rules` table in Supabase |
| **Resolution** | Category-specific rate (bps) → fallback default rate → 0 |
| **Unit** | Basis points (bps): 1500 bps = 15% |
| **Applied to** | `price_pence` (ex-VAT subtotal), NOT `total_pence` |

### The split

```
splitCommission(pricePence, bps):
    commission = round(price × bps / 10000)
    providerNet = price − commission
```

**Example** — £90 job (9,000p), 15% commission (1500 bps):
| Line | Amount |
|---|---|
| Job price (ex-VAT) | £90.00 |
| Platform commission (15%) | −£13.50 |
| **Provider receives** | **£76.50** |
| VAT (collected separately) | £18.00 |
| **Customer paid** | **£108.00** |

### What the provider sees on their invoice

From [invoice-view.tsx](file:///c:/workspace/urban-assist/apps/provider/app/(app)/jobs/[id]/invoice/invoice-view.tsx):

**Customer charge** section:
```
Service                    £90.00
VAT                        £18.00
Total                     £108.00
```

**Your earnings** section:
```
Job price (excl. VAT)      £90.00
Platform commission (15%)  −£13.50
You receive                £76.50
```

> "VAT is collected on the platform's behalf and is not part of your earnings."

---

## 8. Payouts — Stripe Connect (UK)

**Source**: [payouts.ts](file:///c:/workspace/urban-assist/packages/integrations/src/stripe/payouts.ts)

| Property | Value |
|---|---|
| **Connect account type** | Express |
| **Country** | `'GB'` |
| **Capabilities** | `card_payments`, `transfers` |
| **Currency** | `'gbp'` |
| **Business type** | `individual` |

### Payout flow

1. Provider completes Stripe Express onboarding (UK KYC)
2. Job is completed → `claim_booking_payout` RPC (atomic database claim)
3. Platform creates a Stripe Transfer to provider's Connected account
4. Idempotency key prevents double-pay
5. If payout has a hold (dispute/partial refund) → skipped, counted as `held`

### Safety checks

- `assertConnectPayoutReady()` verifies `details_submitted` and `payouts_enabled` before any transfer
- Failed transfers are marked in DB with `failure_reason` and counted
- Disputed bookings are held (`payout_on_hold`) — never silently skipped

---

## 9. UK-Specific Design Decisions — Complete List

| Area | UK-Specific Implementation | Source File |
|---|---|---|
| **Currency** | GBP (£), all amounts in pence | [`format.ts`](file:///c:/workspace/urban-assist/packages/utils/src/format.ts#L1-L6) |
| **VAT** | 20% standard rate | [`constants.ts`](file:///c:/workspace/urban-assist/packages/utils/src/constants.ts#L5) |
| **Timezone** | All times in `Europe/London` | [`format.ts`](file:///c:/workspace/urban-assist/packages/utils/src/format.ts#L13) |
| **Date format** | `en-GB` (DD Mon YYYY) | [`format.ts`](file:///c:/workspace/urban-assist/packages/utils/src/format.ts#L15-L25) |
| **Postcode validation** | UK pattern `^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$` | [`format.ts`](file:///c:/workspace/urban-assist/packages/utils/src/format.ts#L140) |
| **Phone formatting** | +44 UK mobile format | [`format.ts`](file:///c:/workspace/urban-assist/packages/utils/src/format.ts#L128-L138) |
| **Distance** | Haversine km → displayed as miles | [`format.ts`](file:///c:/workspace/urban-assist/packages/utils/src/format.ts#L102) |
| **Stripe region** | `country: 'GB'` on Connect accounts | [`payouts.ts`](file:///c:/workspace/urban-assist/packages/integrations/src/stripe/payouts.ts#L48) |
| **Legal entity** | England & Wales company, London registered office | [`terms/page.tsx`](file:///c:/workspace/urban-assist/apps/customer/app/terms/page.tsx#L30-L32) |
| **Consumer law** | Consumer Rights Act 2015 referenced | [`terms/page.tsx`](file:///c:/workspace/urban-assist/apps/customer/app/terms/page.tsx#L77) |
| **Jurisdiction** | England & Wales (Scotland/NI can use own courts) | [`terms/page.tsx`](file:///c:/workspace/urban-assist/apps/customer/app/terms/page.tsx#L124-L125) |
| **VAT records** | 6-year retention (HMRC requirement) | [`privacy/page.tsx`](file:///c:/workspace/urban-assist/apps/customer/app/privacy/page.tsx#L116) |
| **Regional pricing** | UK postcode prefix-based modifiers | [`pricing-modifiers.ts`](file:///c:/workspace/urban-assist/packages/domain/src/pricing/services/pricing-modifiers.ts) |

---

## 10. Complete Price Breakdown Example

A customer in SW1A books a 2-hour cleaning at 6pm with a 10% promo and £5 wallet credit:

| Step | Calculation | Amount |
|---|---|---|
| SKU base price | `service_skus.min_price_pence` | £80.00 (8,000p) |
| + SW1 modifier (+10%) | `8,000 × 1.10` | £88.00 (8,800p) |
| + Evening modifier (+5%) | `8,800 × 1.05` → combined: `8,000 × 1.15` | £92.00 (9,200p) |
| Promo discount (10%) | `round(9,200 × 10 / 100)` | −£9.20 (−920p) |
| **Subtotal** | `9,200 − 920` | **£82.80** (8,280p) |
| VAT (20%) | `round(8,280 × 0.20)` | £16.56 (1,656p) |
| **Total** | `8,280 + 1,656` | **£99.36** (9,936p) |
| Wallet credit | applied | −£5.00 (−500p) |
| **Amount charged** | `9,936 − 500` | **£94.36** (9,436p) |

Provider payout (assuming 15% commission):
| Line | Amount |
|---|---|
| Job price (ex-VAT) | £82.80 |
| Commission (15%) | −£12.42 |
| **Provider receives** | **£70.38** |
| Platform keeps | £12.42 commission + £16.56 VAT |

---

## Source Map — Key Files

| File | What it does |
|---|---|
| [`packages/domain/src/pricing/services/pricing-service.ts`](file:///c:/workspace/urban-assist/packages/domain/src/pricing/services/pricing-service.ts) | `quote()`, `resolveServicePrice()` — core price math |
| [`packages/domain/src/pricing/services/pricing-modifiers.ts`](file:///c:/workspace/urban-assist/packages/domain/src/pricing/services/pricing-modifiers.ts) | Regional/time surcharges, postcode matching |
| [`packages/domain/src/bookings/services/booking-service.ts`](file:///c:/workspace/urban-assist/packages/domain/src/bookings/services/booking-service.ts) | `createBooking()`, `cancelBooking()`, `rescheduleBooking()`, `updateJobStatus()` |
| [`packages/utils/src/constants.ts`](file:///c:/workspace/urban-assist/packages/utils/src/constants.ts) | `VAT_RATE`, `OFFER_TTL_SECONDS`, `CANCELLATION_POLICY` |
| [`packages/utils/src/format.ts`](file:///c:/workspace/urban-assist/packages/utils/src/format.ts) | `pence()`, `ukDate()`, `ukDateTime()`, `londonWallTimeToUtc()`, UK postcode regex |
| [`packages/ui/src/price-summary.tsx`](file:///c:/workspace/urban-assist/packages/ui/src/price-summary.tsx) | Shared price breakdown component (used in cart, checkout, invoice) |
| [`packages/integrations/src/stripe/client.ts`](file:///c:/workspace/urban-assist/packages/integrations/src/stripe/client.ts) | `createBookingIntent()`, `refundPaymentIntent()`, `createTipIntent()` |
| [`packages/integrations/src/stripe/payouts.ts`](file:///c:/workspace/urban-assist/packages/integrations/src/stripe/payouts.ts) | Stripe Connect onboarding, `releaseProviderEarnings()` |
| [`packages/types/src/domain/booking.ts`](file:///c:/workspace/urban-assist/packages/types/src/domain/booking.ts) | `Booking` type, `BookingStatus` union |
| [`packages/types/src/domain/payment.ts`](file:///c:/workspace/urban-assist/packages/types/src/domain/payment.ts) | `Payment` type, `PaymentMethod`, `PaymentStatus` |
| [`packages/types/src/domain/financial.ts`](file:///c:/workspace/urban-assist/packages/types/src/domain/financial.ts) | `FinancialMetrics`, `ProviderPayoutSummary` |
| [`apps/customer/app/api/quote/route.ts`](file:///c:/workspace/urban-assist/apps/customer/app/api/quote/route.ts) | Customer-facing quote endpoint |
| [`apps/customer/app/terms/page.tsx`](file:///c:/workspace/urban-assist/apps/customer/app/terms/page.tsx) | T&Cs — pricing, cancellation, UK consumer law |
| [`apps/provider/lib/provider-data.ts`](file:///c:/workspace/urban-assist/apps/provider/lib/provider-data.ts) | Commission resolution, `offerEarnings()`, `splitCommission()` |
| [`apps/provider/app/(app)/jobs/[id]/invoice/invoice-view.tsx`](file:///c:/workspace/urban-assist/apps/provider/app/(app)/jobs/[id]/invoice/invoice-view.tsx) | Provider-facing job statement/invoice |
