# Urban Company Cart State Machine Specification

## 1. Executive Summary & Lifecycle Overview

The cart subsystem in Urban Company (`com.urbanclap.urbanclap`) governs service selection, item quantity mutations, cross-category isolation rules, minimum checkout thresholds, promotional voucher discounts, and two-tier local-to-cloud synchronization.

Decompiled bytecode from `classes4.dex` (`com.urbanclap.checkoutcart`), `classes5.dex` (`com.urbanclap.urbanclap.ucshared.models.uccart`), and extracted string symbols from Hermes bytecode (`react_native_default.js`) demonstrate that Urban Company enforces a strict **deterministic finite state machine (FSM)** for cart operations.

```
       +-----------------------------------------------------------+
       |                                                           |
       v                                                           |
  +---------+   Add First Item (Same Category)    +----------+     |
  |  EMPTY  | ----------------------------------> |  ACTIVE  | <---+
  +---------+                                     +----------+     |
       ^   ^                                        |      ^       |
       |   | Decrement Last Item                    |      |       |
       |   +----------------------------------------+      |       |
       |                                            |      |       |
       | Add Item from Different Category           |      | Mutation
       |                                            v      | Completed
       |                              +-----------------------+    |
       |                              |       MUTATING        | ---+
       |                              | (Atomic Room UPDATE)  |
       |                              +-----------------------+
       |                                            |
       |                                            | Verify Limits & City
       |                                            v
       |                              +-----------------------+
       |                              | VALIDATING_GUARDRAILS |
       |                              | (Min Order & Category)|
       |                              +-----------------------+
       |                                    |           |
       |   Category Conflict Confirmed      |           | Valid
       |   (FFv2_ClearCartConfirm)          |           v
       +------------------------------------+     +-------------------+
                                                  |  SYNCING_REMOTE   |
                                                  | (Persistent Cart) |
                                                  +-------------------+
                                                            |
                                                            | Tap "Proceed"
                                                            v
                                                  +--------------------+
                                                  | CHECKOUT_INITIATED |
                                                  |  (Slot Selection)  |
                                                  +--------------------+
                                                            |
                                                            | Payment Completed
                                                            v
                                                  +--------------------+
                                                  |    ORDER_LOCKED    |
                                                  | (Cart Transferred) |
                                                  +--------------------+
```

---

## 2. Formal Cart States & Invariants

| State Name | Local Room State (`packageItems`) | Remote State (`PersistentCart`) | UI Presentation | Invariants & Constraints |
|---|---|---|---|---|
| `EMPTY` | Row count = 0 | `draftOrderId = null`, `packages = []` | Sticky bottom bar hidden (`View.GONE`) | Total bill = Rs. 0; No items eligible for checkout. |
| `ACTIVE` | Rows > 0, all share matching `categoryKey` & `cityKey` | Synchronized or pending debounce sync | `IStickyView` visible above navigation bar | Subtotal > 0; Quantity matches sum of `packageItems.quantity`. |
| `MUTATING` | Executing atomic SQL (`quantity + 1` or `quantity - 1`) | Transient; debouncing remote sync | Button micro-animations active (`+`/`-` disabled) | Thread-safe transaction on SQLite database connection. |
| `VALIDATING_GUARDRAILS` | Validating subtotal against `minimumBookingAmount` | Validating catalog pricing rules | Displays warning pill if below minimum threshold | Proceed CTA disabled if `subtotal < minimumBookingAmount`. |
| `CATEGORY_CONFLICT` | Pre-existing items from `categoryKey_A` | Unchanged | Modal `FFv2_ClearCartConfirm` bottom sheet | Blocks adding items from `categoryKey_B` without explicit flush. |
| `SYNCING_REMOTE` | Local DB holds latest mutations | RPC `/v2/growth/customerJourney/updatePackageSelection` in flight | Micro-spinner on Sticky CTA or silent background sync | Idempotent payload containing all active `(itemId, quantity)`. |
| `CHECKOUT_INITIATED` | Persisted and locked for modification | `draftOrderId` generated and bound | Navigates to Questionnaire / Slot selection | Inventory reserved; slot selection countdown active. |
| `ORDER_LOCKED` | Cleared via `DELETE FROM packageItems` | Transferred to `/v2/delivery/bpr/` | Navigates to Booking Post Request (`bprScreenV2`) | Cart cleared; converted to confirmed booking. |

---

## 3. State Transition Matrix

| Current State | Event / Trigger | Guard Condition | Next State | Action / Side Effects |
|---|---|---|---|---|
| `EMPTY` | `ITEM_ADD(item, category, city)` | `true` | `ACTIVE` | Insert row into `packageItems`; animate `IStickyView` slide-up. |
| `ACTIVE` | `ITEM_INCREMENT(itemId)` | `quantity < maxAllowed` | `MUTATING` | Execute `UPDATE packageItems SET quantity = quantity + 1`. |
| `ACTIVE` | `ITEM_DECREMENT(itemId)` | `quantity > 1` | `MUTATING` | Execute `UPDATE packageItems SET quantity = quantity - 1`. |
| `ACTIVE` | `ITEM_DECREMENT(itemId)` | `quantity == 1 && totalItems == 1` | `EMPTY` | Execute `DELETE FROM packageItems WHERE itemId = ?`; hide sticky bar. |
| `ACTIVE` | `ITEM_ADD(item, newCategory, city)` | `newCategory != currentCategory` | `CATEGORY_CONFLICT` | Display `FFv2_ClearCartConfirm` bottom sheet; halt addition. |
| `CATEGORY_CONFLICT`| `CONFIRM_CLEAR_CART` | `true` | `ACTIVE` | Execute `DELETE FROM packageItems`; insert new category item. |
| `CATEGORY_CONFLICT`| `DISMISS_CLEAR_CART` | `true` | `ACTIVE` | Retain existing cart items; dismiss bottom sheet. |
| `MUTATING` | `MUTATION_SUCCESS` | `subtotal >= minimumBookingAmount` | `ACTIVE` | Recalculate bill subtotal; trigger debounced remote sync. |
| `MUTATING` | `MUTATION_SUCCESS` | `subtotal < minimumBookingAmount` | `VALIDATING_GUARDRAILS` | Enable alert banner: "Add Rs. X more to proceed". |
| `ACTIVE` | `PROCEED_TO_CHECKOUT` | `subtotal >= minimumBookingAmount` | `SYNCING_REMOTE` | Call `/v2/growth/customerJourney/initiateCheckoutOrder`. |
| `SYNCING_REMOTE` | `SYNC_SUCCESS` | `draftOrderId != null` | `CHECKOUT_INITIATED` | Launch slot scheduler and questionnaire screen. |
| `SYNCING_REMOTE` | `SYNC_FAILURE` | Retry count < 3 | `ACTIVE` | Show toast "Could not update cart. Retrying..."; rollback UI. |
| `CHECKOUT_INITIATED` | `ORDER_CREATED` | Payment / Booking confirmed | `ORDER_LOCKED` | Execute `DELETE FROM packageItems`; redirect to `bprScreenV2`. |

---

## 4. Cross-Category Guardrails & Locality Enforcement

### 4.1 Business & Architectural Rationale
Urban Company's service marketplace operates on strict **specialized technician dispatch**:
- A salon beautician cannot service an air conditioner.
- A home cleaning professional cannot perform bathroom plumbing.
- Pricing ratecards, slot durations, and travel geofences are partitioned per `(categoryKey, cityKey)`.

Consequently, the mobile client prohibits multi-category aggregation in a single checkout order.

### 4.2 SQLite Constraint Enforcement
As extracted from `classes5.dex` (`PackageItemDao_Impl.java`), the database enforces scoped deletion:

```sql
DELETE FROM packageItems WHERE categoryKey = ? AND cityKey = ?;
```

When a user switches cities or selects an item from a different top-level category, the application forces a clean slate rather than creating invalid mixed orders.

### 4.3 `FFv2_ClearCartConfirm` Bottom Sheet Flow
Extracted string symbols from `react_native_default.js` confirm the user-facing modal flow:
- `FFv2_ClearCartConfirm`
- `clearCart.title`: *"Replace cart items?"*
- `clearCart.description`: *"Your cart contains items from [Previous Category]. Do you want to discard them and add items from [New Category]?"*
- `clearCart.cancel`: *"Cancel"*
- `clearCart.confirm`: *"Replace"*
- `newHomescreen/open/clearCartConfirm`

```
+-------------------------------------------------------------+
|                     Replace cart items?                     |
|                                                             |
| Your cart contains services from 'Salon for Men'. A booking |
| can only contain services from one category at a time.     |
| Discard existing items and add 'AC Service'?                |
|                                                             |
|  [ Cancel ]                             [ Replace Items ]   |
+-------------------------------------------------------------+
```

---

## 5. Minimum Order Amounts & Bill Calculation

### 5.1 Minimum Booking Thresholds (`minimumBookingAmount`)
Defined in `CategoryQuestions.java` and retrieved via `/v2/growth/qna/getCategoryQuestions` or `/v1/categoryquestions/getPricingSummary`:
- Field: `minimumBookingAmount: int` (e.g. Rs. 249 for Salon, Rs. 499 for AC Repair).
- Client-Side Validation Rule:
  ```typescript
  const isEligibleForCheckout = (subtotal: number, minAmount: number): boolean => {
    return subtotal >= minAmount;
  };
  const shortfall = Math.max(0, minimumBookingAmount - subtotal);
  ```

### 5.2 Dynamic Pricing Breakdown Formula
When an item is added or incremented, the pricing engine computes the order summary:

$$\text{ItemTotal} = \sum_{i=1}^{n} (\text{quantity}_i \times \text{unitPrice}_i)$$

$$\text{GrossSubtotal} = \text{ItemTotal} + \text{AddOnsTotal}$$

$$\text{DiscountedSubtotal} = \text{GrossSubtotal} - \text{CouponDiscount} - \text{MembershipDiscount}$$

$$\text{FinalPayable} = \text{DiscountedSubtotal} + \text{TaxesAndFee} + \text{SurgeAmount}$$

If $\text{GrossSubtotal} < \text{minimumBookingAmount}$, the checkout CTA button remains disabled:
```
[ View Cart (Rs. 199) ]   ->   "Add services worth Rs. 50 more to checkout"
```

---

## 6. Voucher & Promotional Discount Lifecycle

Urban Company manages discounts via a dedicated coupon lifecycle state machine coordinating with REST endpoints under `/v2/growth/customerJourney/`:

```
               +--------------------------------------------------+
               |                                                  |
               v                                                  |
       +---------------+   Tap "Apply" on Coupon Card             |
       |   NO_COUPON   | ----------------------------------+      |
       +---------------+                                   |      |
               ^                                           |      |
               |                                           v      |
               |                            +------------------+  |
               |                            | COUPON_APPLYING  |  |
               |                            +------------------+  |
               |                                     |            |
               |            /validateCouponForCheckout            |
               |                        |            |            |
               |           Invalid Code |            | Valid Code |
               |                        v            v            |
               |              +----------------+   +------------+ |
               +------------- | COUPON_INVALID |   |   COUPON_  | |
                              +----------------+   |   APPLIED  | |
                                                   +------------+ |
                                                         |        |
                                             Cart Mutated / Below |
                                             Threshold            |
                                                         +--------+
```

### 6.1 Coupon Endpoints & Actions
- Query Available Coupons: `/v2/growth/customerJourney/getActiveCouponsAndOffers`
- Apply Coupon Trigger: `applyCouponFromCouponCard` / `applyCouponFromTextbox`
- Validate Coupon: `/v2/growth/customerJourney/validateCouponForCheckout`
- Commit Coupon to Draft: `/v2/growth/customerJourney/updateCoupon`
- Remove Coupon: `removeCoupon` / `clearCoupon`

### 6.2 Validation Rules
1. **Minimum Spend Rule**: `cartSubtotal >= coupon.minOrderValue`.
2. **Category / SKU Scope**: Validates `categoryKey` against `coupon.applicableCategories`.
3. **User Eligibility**: First-time user (`NEWUSER`) vs. Plus Member discount.
4. **Auto-Revocation**: If a cart item is decremented such that $\text{subtotal} < \text{minOrderValue}$, the coupon state immediately transitions to `COUPON_INVALID`, emitting `INVALID_DISCOUNT_PATH` and re-computing the full payable price.

---

## 7. Two-Tier Local & Remote Cart Synchronization

Urban Company balances instant offline responsiveness with cloud transaction consistency using a **two-tier architecture**:

```
+---------------------------------------------------------------------------------+
|                                 CLIENT DEVICE                                   |
|                                                                                 |
|  [ User Tap "+" ]                                                               |
|         |                                                                       |
|         v (Synchronous, 0ms)                                                    |
|  +------------------------------+                                               |
|  | Local SQLite (`packageItems`)| <== Single Source of Truth for Immediate UI   |
|  +------------------------------+                                               |
|         |                                                                       |
|         v (Debounce 300ms)                                                      |
|  +------------------------------+                                               |
|  |     PersistentCartUtils      |                                               |
|  +------------------------------+                                               |
+---------|-----------------------------------------------------------------------+
          |
          v HTTPS POST (REST RPC)
+---------------------------------------------------------------------------------+
|                                URBAN COMPANY BACKEND                            |
|                                                                                 |
|  Endpoint: /v2/growth/customerJourney/updatePackageSelection                    |
|  Payload:                                                                       |
|  {                                                                              |
|    "categoryKey": "salon_for_men",                                              |
|    "cityKey": "delhi",                                                          |
|    "packages": [                                                                |
|      { "itemId": "item_haircut_01", "quantity": 1 }                             |
|    ],                                                                           |
|    "draftOrderId": "do_982347192"                                               |
|  }                                                                              |
|                                                                                 |
|  Response: 200 OK                                                               |
|  {                                                                              |
|    "success": true,                                                             |
|    "billSummary": { "subtotal": 299, "tax": 53, "finalAmount": 352 },          |
|    "persistedCartId": "pc_3948102"                                              |
|  }                                                                              |
+---------------------------------------------------------------------------------+
```

### 7.1 Key Synchronization Invariants
1. **Zero-Latency UI Optimism**: The catalog UI updates its quantity badges and sticky bottom bar instantaneously from `packageItems` via `ICart` without waiting for the network.
2. **Debounced Network Batching**: Multiple rapid increments are batched via `PersistentCartUtils` with a 300ms debounce timer before dispatching `/v2/growth/customerJourney/updatePackageSelection`.
3. **Session Reconnect Reconciliation**:
   - On app launch, `getPersistentCart` is called.
   - If the local Room DB is empty, the remote packages hydrate `packageItems`.
   - If local mutations exist, `updatePackageSelection` overwrites the remote draft order with local client truth.
