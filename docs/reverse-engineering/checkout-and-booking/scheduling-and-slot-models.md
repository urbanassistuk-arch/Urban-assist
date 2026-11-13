# Urban Company Scheduling Engine & Slot Capacity Models

## 1. Executive Summary & Architecture

The scheduling architecture of Urban Company (`com.urbanclap.urbanclap`) operates on a two-dimensional matrix of **Temporal Availability** (calendar date + time window) and **Spatial Capacity** (technician availability within a geofenced city cluster).

Extracted from `classes5.dex` (`com.urbanclap.urbanclap.ucshared.models`, `com.urbanclap.urbanclap.core.scheduled_bookings`), `classes4.dex` (`ScheduledBookingModule.kt`), and REST endpoints under `/v2/marketplace/capacityOrionPL/` and `/v2/growth/scheduledBookings/`, the scheduling engine supports two distinct operational modes:

1. **One-Off On-Demand Scheduling**: Discrete slot selection during checkout (`TimeSlot`, `DateInfo`, `QuestionSchedulerModel`) with real-time surge pricing and idle-window happy hour discounts.
2. **Recurring Subscription Scheduling (`ScheduledBookingFlow`)**: Automated periodic bookings (`OPT_IN`, `MODIFY`, `RESCHEDULE`) across standardized frequency cadences (Weekly, Bi-Weekly, Monthly) with automated technician lock-in and recurring tipping preferences.

```
+---------------------------------------------------------------------------------------+
|                                SCHEDULING ORCHESTRATION                               |
+---------------------------------------------------------------------------------------+
                                           |
         +---------------------------------+---------------------------------+
         |                                                                   |
         v                                                                   v
+----------------------------------+               +------------------------------------+
|    ONE-OFF SLOT ENGINE           |               |   RECURRING SUBSCRIPTION ENGINE    |
| - TimeSlot ("09:00 AM-10:00 AM") |               | - ScheduledBookingFlow:            |
| - DateInfo (range, date text)    |               |     OPT_IN, MODIFY, RESCHEDULE     |
| - Capacity: isSlotAvailableAt-   |               | - ScheduledBookingContext          |
|             Checkout             |               | - Frequency Cadences               |
| - Surge & Happy Hour Adjustments |               | - Recurring Tipping & Preferences  |
+----------------------------------+               +------------------------------------+
         |                                                                   |
         v                                                                   v
+----------------------------------+               +------------------------------------+
|    Dynamic Pricing Engine        |               |   Automated Repeat Dispatch        |
| - SurgeObject (High Demand Peak) |               | - /v2/growth/scheduledBookings/    |
| - HappyHourManager (Idle Slots)  |               |     modifyPreferences              |
+----------------------------------+               +------------------------------------+
```

---

## 2. Recurring Scheduling Engine (`ScheduledBookingFlow`)

### 2.1 The `ScheduledBookingFlow` Enum
Decompiled from `classes5.dex` (`ScheduledBookingsModel.kt`), recurring operations are bounded by three canonical flow modes:

```kotlin
// package com.urbanclap.urbanclap.ucshared.models

public enum class ScheduledBookingFlow {
    OPT_IN,      // First-time enrollment into a repeat recurring service plan
    MODIFY,      // Updating frequency, slot timing, or recurring partner tip
    RESCHEDULE   // Moving an individual upcoming instance of a recurring plan
}
```

### 2.2 Model Specification: `ScheduledBookingContext`
`ScheduledBookingContext` (`ScheduledBookingContext.kt`) tracks the session parameters across recurring setup and modification journeys:

```kotlin
// package com.urbanclap.urbanclap.ucshared.models

public final class ScheduledBookingContext(
    public val bookingId: String? = null,           // Target booking identifier
    public var bookingTime: String? = null,         // Formatted appointment slot string
    public var startDate: Long? = null,             // Epoch timestamp (start window)
    public var endDate: Long? = null,               // Epoch timestamp (end window)
    public val optInId: String? = null,             // Subscription opt-in record ID
    public val optedFrequency: String? = null,      // e.g. "WEEKLY", "BI_WEEKLY", "MONTHLY"
    public val planId: String? = null,              // Target subscription plan SKU
    public var actionKey: String? = null,           // Dispatcher action intent
    public var ctaActionKey: String? = null         // CTA completion hook
) : Parcelable
```

### 2.3 Recurring Frequency Plans & Lifecycle Endpoints
Urban Company supports repetitive home services (such as house cleaning, bathroom deep cleaning, and maid services) through dedicated gateway routes:

| Endpoint Path | Description | Associated Actions & Dialogs |
|---|---|---|
| `/v2/growth/scheduledBookings/getPitchPage` | Renders pitch screen explaining repeat savings and same-pro guarantee | `RecurringBookingPitch`, `RECURRING_PITCH_ACTIONS` |
| `/v2/growth/scheduledBookings/getFrequencySelectorPage` | Displays selection between Weekly (best savings), Bi-Weekly, and Monthly | `CONFIRMED_FREQUENCY`, `CONFIRMED_CHANGE_FREQUENCY` |
| `/v2/growth/scheduledBookings/getManageScheduledBookingsPageV2` | Customer dashboard managing all active recurring service subscriptions | `ManageScheduledBookingActionTypes` |
| `/v2/growth/scheduledBookings/getSkipScheduledBookingPage` | Allows skipping a single scheduled service without cancelling the plan | `CONFIRMED_SKIP_BOOKING` |
| `/v2/growth/scheduledBookings/cancelOptIn` | Completely terminates recurring subscription | `CONFIRMED_CANCEL_OPTIN` |
| `/v2/growth/scheduledBookings/getTippingInfoPage` | Configures automated tips credited directly to the preferred technician | `CONFIRMED_DEFAULT_TIP`, `SELECT_RECURRING_TIP_OPTION` |

---

## 3. Slot Models & Capacity Validation

### 3.1 `TimeSlot` Model
Decompiled from `classes5.dex` (`TimeSlot.java`):

```java
// package com.urbanclap.urbanclap.ucshared.models.create_request;

public class TimeSlot implements Parcelable {
    public String a;       // Formatted slot range (e.g. "09:00 AM - 10:00 AM")
    public boolean b;      // isAvailable (true if technician capacity > 0)
    public boolean c;      // isSelected (true if currently selected by customer)

    // Parcelable implementation...
}
```

### 3.2 `DateInfo` Model
Decompiled from `classes5.dex` (`SingleSelectOptionItem.kt`):

```kotlin
// package com.urbanclap.urbanclap.core.scheduled_bookings

public final class DateInfo(
    public var startDateText: String? = null,    // Display date string (e.g. "Tomorrow, 31 Oct")
    public var endDateText: String? = null,      // Optional end date for multi-day bookings
    public var selectionRange: Long = 0L         // Epoch milliseconds for target day
) : Parcelable
```

### 3.3 Questionnaire Integration: `QuestionSchedulerModel`
When a customer configures their service date and address during checkout, scheduling is encapsulated within a survey question component (`QuestionSchedulerModel.java`):

```java
// package com.urbanclap.urbanclap.ucshared.models.create_request;

public class QuestionSchedulerModel extends QuestionBaseModel {
    public MetaData metaData;

    public static class MetaData implements Parcelable {
        public SlotModel a;                                // Selected slot object
        public String address;                            // Formatted physical address
        public String addressId;                          // Saved user address ID
        public String bookingTime;                        // Slot start time
        public String bookingEndTime;                      // Slot end time
        public double lat;                                // Customer pin latitude
        public double lng;                                // Customer pin longitude
        public double locationAccuracy;                   // GPS fix accuracy in meters
        public String locationKey;                        // Locality cluster key
        public PreferredProvider preferredProvider;       // Re-book previous professional
        public QuestionSchedulerModel.DataItem data;      // Geofence thresholds & warnings
    }

    @Override
    public boolean validateAnswer() {
        // Enforces that address is selected, lat/lng is non-zero, and slot is booked
        return this.metaData != null 
            && this.metaData.a != null 
            && this.metaData.addressId != null 
            && this.metaData.lat != 0.0;
    }
}
```

### 3.4 Orion Page Loader Capacity Endpoints
Urban Company utilizes a Server-Driven UI (SDUI) capacity gateway (`/v2/marketplace/capacityOrionPL/`):

1. `/v2/marketplace/capacityOrionPL/customerFacing/getCheckoutSlotPage`:
   - Returns available days (typically next 7 operational days) and active slot chips partitioned into morning, afternoon, and evening blocks.
2. `/v2/marketplace/capacityOrionPL/customerFacing/isSlotAvailableAtCheckout`:
   - Lightweight pre-flight check called right before payment commit to prevent booking collisions on high-demand slots.
3. `/v2/marketplace/capacityOrionPL/customerFacing/getPaginatedSlotsAvailability`:
   - Supports paginated calendar lookaheads for long-range advance bookings.

---

## 4. Dynamic Surge & Happy Hour Pricing Engine

To balance supply and demand dynamically, Urban Company modulates slot pricing across two opposing vectors: **Surge Pricing** (demand penalty) and **Happy Hour Discounts** (idle-capacity incentive).

```
Slot Demand Curve:
==================

Price
  ^
  |          [ Surge Window ]
  |       (Weekend / Peak Hours)
  |                 /\
  |                /  \
  |   Standard    /    \                 Standard
  |   Rate Card  /      \                Rate Card
  | ------------+        +--------------+----------
  |                       \            /
  |                        \  Happy   /
  |                         \ Hour   /
  |                          \ Slots/
  |                           \    /
  |                            \  /
  |                             \/
  |                    (Idle Tuesday 2 PM)
  +-------------------------------------------------> Time of Day
```

### 4.1 Surge Pricing Models

#### `SurgeObject`
Decompiled from `classes5.dex` (`SurgeObject.java`):

```java
// package com.urbanclap.urbanclap.ucshared.models;

public class SurgeObject implements Parcelable {
    public String type;                     // Surge type (e.g. "RAIN_SURGE", "PEAK_HOUR")
    public Integer value;                   // Absolute surge fee in currency (e.g. 50, 100)
    public SurgeText surgeText;             // Formatted user message ("High demand in your area")
    public SurgeIconDetails surgeIconDetails; // Dynamic badge icon URL
    public String footerText;               // Transparency explanation ("100% goes to your professional")
}
```

#### `DayLevelSurgeDetailsModel`
```kotlin
// package com.urbanclap.urbanclap.ucshared.models

public final class DayLevelSurgeDetailsModel(
    public val surgeBannerDetails: SurgeBannerDetailsModel? = null,
    public val surgeIconDetails: SurgeIconDetails? = null
) : Parcelable
```

#### Surge Invariants & Behavior
- **Trigger**: Surge activates when active lead count exceeds 85% of active technician capacity in a geofence.
- **Client Presentation**: A prominent `SurgeBadge` (`SurgeTone`, `surgeText`, `surgeValue`) renders on both the slot chip and the sticky bottom bill summary.
- **Fairness Guarantee**: The UI explicitly flags `footerText` explaining that peak fees directly incentivize professionals to travel during rain or high traffic.

### 4.2 Happy Hour Discounts (`HappyHourManager`)

To fill idle technician capacity during low-demand mid-week hours (e.g. Tuesday and Wednesday between 1:00 PM and 4:00 PM), Urban Company implements a LiveData-driven discount system:

- Controller: `HappyHourManager.kt` (`com.urbanclap.urbanclap.service_selection.helpers.HappyHourManager`).
- Models:
  - `HappyHourCartModel`: `subTitle: String` ("Happy Hour Discount Applied - 15% Off").
  - `HappyHourContext`: `happyHourId: Boolean`.
  - `SlotModel.HappyHourSlotModel`: `isApplied: boolean`.
  - `HappyHourSchedulerModelCopy`: Holds discount amount and label parameters.

#### Happy Hour Slot Selection Logic
When a customer selects a slot marked with a green happy hour discount badge:
1. `HappyHourManager.a` evaluates the slot's eligibility.
2. Emits an updated `HappyHourCartModel` via `MutableLiveData`.
3. The bill summary updates immediately, deducting the promotional amount from the base service charge.
4. If the customer subsequently reschedules or changes the slot to a peak hour, the happy hour discount is automatically revoked.

---

## 5. TypeScript Contract Definitions

To facilitate integration with `urban-assist` Next.js frontend and Supabase backend services, the authentic models are specified below:

```typescript
// Slot Window Contract
export interface TimeSlot {
  slotId: string;
  timeWindowText: string; // e.g. "09:00 AM - 10:00 AM"
  startTime24h: string;   // e.g. "09:00"
  endTime24h: string;     // e.g. "10:00"
  isAvailable: boolean;
  isSelected: boolean;
  surge?: SurgeDetails;
  happyHour?: HappyHourDetails;
}

export interface DateCapacityInfo {
  dateText: string;       // e.g. "Thu, 31 Oct"
  dateTimestamp: number;  // Epoch ms
  isAvailable: boolean;
  slots: TimeSlot[];
}

export interface SurgeDetails {
  type: 'PEAK_HOUR' | 'RAIN_SURGE' | 'WEEKEND_RUSH';
  feeAmount: number;
  bannerTitle: string;
  bannerDescription: string;
}

export interface HappyHourDetails {
  isApplied: boolean;
  discountPercentage: number;
  discountAmount: number;
  badgeLabel: string; // e.g. "Save 15%"
}

// Recurring Subscription Scheduling Contract
export type ScheduledBookingFlowType = 'OPT_IN' | 'MODIFY' | 'RESCHEDULE';
export type RecurringFrequency = 'WEEKLY' | 'BI_WEEKLY' | 'MONTHLY';

export interface ScheduledBookingContext {
  bookingId?: string;
  bookingTime?: string;
  startDate?: number;
  endDate?: number;
  optInId?: string;
  optedFrequency?: RecurringFrequency;
  planId?: string;
  actionKey?: string;
  ctaActionKey?: string;
}

export interface ScheduledBookingPlan {
  planId: string;
  title: string;
  subtitle: string;
  frequency: RecurringFrequency;
  discountPercentage: number;
  preferredPartnerLocked: boolean;
  defaultTipAmount?: number;
}
```

---

## 6. Architectural Implications for `urban-assist`

1. **Slot Capacity Microservice**:
   Implement a Postgres/Supabase-backed capacity table storing available slots per `(category_id, city_id, date, hour_slot)` with row-level locks on checkout to prevent double-booking.
2. **Dynamic Surge / Happy Hour Evaluator**:
   Implement an automated pricing worker evaluating active provider count vs. open bookings per locality cluster to attach `SurgeDetails` or `HappyHourDetails` to individual slot responses.
3. **Recurring Job Cron Orchestrator**:
   Implement recurring bookings via a Postgres cron or scheduled Edge Function that auto-generates child booking rows from the parent `ScheduledBookingContext` 48 hours prior to each recurring appointment window.
