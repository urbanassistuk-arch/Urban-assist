/**
 * Urban Company Authentic Catalogue & Taxonomy Type Definitions
 *
 * Reverse-engineered from authentic Android package `com.urbanclap.urbanclap` (v7.6.90).
 * Provides exhaustive TypeScript type definitions and interfaces for:
 * 1. 4-Tier Service Taxonomy (L1 Category -> L2 Discovery/QnA -> L3 Package -> L4 Variant/AddOn)
 * 2. Dynamic Pricing & Lookup Contracts (DynamicFragmentPricingManager, LookUpPriceModel)
 * 3. Surge Pricing & Happy Hour Incentive Engines
 * 4. Transparent Labor/Parts Rate Cards
 * 5. Supabase PostgreSQL Entity Mappings & Next.js Frontend Store State
 */

// ============================================================================
// 1. PRIMITIVES & CORE VALUE OBJECTS
// ============================================================================

/**
 * Visual asset representation corresponding to `com.urbanclap.urbanclap.common.PictureObject`
 */
export interface PictureObject {
  url: string;
  aspectRatio?: number;
  width?: number;
  height?: number;
  type?: string;
}

/**
 * Styled text token corresponding to `com.urbanclap.urbanclap.ucshared.models.TextModel`
 */
export interface TextModel {
  text: string;
  color?: string;
  font?: string;
  size?: number;
}

/**
 * Action dispatcher token corresponding to `com.urbanclap.urbanclap.ucshared.extras.TapAction`
 */
export type TapActionType =
  | 'DEEPLINK'
  | 'OPEN_BOTTOM_SHEET'
  | 'SCROLL_TO_SECTION'
  | 'NAVIGATE_TO_SLOT_PICKER'
  | 'ADD_ITEM_TO_CART'
  | 'LAUNCH_ORION_MF';

export interface TapAction {
  actionType: TapActionType | string;
  deeplinkUrl?: string;
  params?: Record<string, unknown>;
}

/**
 * Tracking analytics payload corresponding to `com.urbanclap.urbanclap.ucshared.extras.Analytics`
 */
export interface Analytics {
  screenName?: string;
  eventName?: string;
  categoryKey?: string;
  properties?: Record<string, string | number | boolean>;
}

/**
 * Geospatial location context corresponding to `DiscoveryLocation` and `LocationContext`
 */
export interface LocationContext {
  lat: number;
  long: number;
  cityKey: string;
  placeId?: string;
  addressId?: string;
  details?: string;
  postalCode?: string;
}

// ============================================================================
// 2. TIER 1 (L1) — CATEGORY MODELS
// ============================================================================

/**
 * Co-branding / Partner collaboration model
 */
export interface CollaborationModel {
  partnerId: string;
  partnerName: string;
  logo: PictureObject;
  sponsorBadgeText?: string;
}

/**
 * Behavioral flow control flags extracted from `Category.java`
 */
export interface CategoryBehaviorFlags {
  /** When true, bypasses questionnaire and immediately renders the minified service package listing */
  isEnableFastBookingFlow: boolean;
  /** When true, skips intermediate cart review screen and opens time slot picker directly in two taps */
  isTwoClickBookingEnabled: boolean;
  /** When true, questionnaire is laid out in a single vertical scrolling container rather than multi-page fragments */
  isSinglePageQnAEnabled: boolean;
  /** When true, customer is prompted to select a preferred technician or previously 5-star rated pro */
  isProviderPreferenceEnabled: boolean;
  /** When true, category supports direct digital checkout; when false, category operates via consultation / lead gen */
  mIsBooking: boolean;
  /** When true, activates Server-Driven UI (Nebula / Luminosity) landing page with storytelling cards */
  mIsLuminosityEnabled: boolean;
}

/**
 * Root Tier 1 (L1) Category model corresponding to
 * `com.urbanclap.urbanclap.ucshared.models.postbox.request_models.common.Category`
 */
export interface Category extends CategoryBehaviorFlags {
  /** Database UUID */
  mId?: string;
  /** Canonical slug key (e.g. 'salon_for_women', 'ac_repair', 'cleaning') */
  mKeyname: string;
  /** User-visible title (e.g. 'Salon for Women', 'AC Service & Repair') */
  mDisplayName: string;
  /** Secondary subtitle or marketing callout (e.g. 'Starts at ₹499') */
  displayText?: string;
  /** Theme hex color (e.g. '#FF5722') */
  mColor?: string;
  /** Typography token name (e.g. 'Gilroy-Bold') */
  mFontName?: string;
  /** Lexicographical / numerical sort order */
  mOrderIndex?: string;
  /** Gross Service Value benchmark */
  gsv?: number;
  /** Card thumbnail illustration */
  pictureObject?: PictureObject;
  /** Server-Driven UI layout template subtype */
  templateSubtype?: string;
  /** Target deeplink route */
  cta?: string;
  /** Button label */
  ctaText?: string;
  /** Plaintext overview */
  description?: string;
  /** Rich text description */
  descriptionText?: string;
  /** Scope bullet points */
  descriptionTextList?: string[];
  /** Promotional offer text (e.g. 'Save up to ₹250') */
  offerText?: string;
  /** Brand partner metadata */
  collaborationModel?: CollaborationModel;
  /** Mobile campaign attribution UUID */
  mUuidAppflyer?: string;
}

// ============================================================================
// 3. TIER 2 (L2) — DISCOVERY & QUESTIONNAIRE MODELS
// ============================================================================

/**
 * Next action button configuration on Luminosity landing page (`NextCta.kt`)
 */
export interface NextCta {
  text: TextModel;
  bg_color: string;
  border_color: string;
  tapAction: TapAction;
  analytics?: Analytics;
}

/**
 * UC Plus subscription upsell block
 */
export interface SubscriptionDetail {
  isEligible: boolean;
  discountText?: string;
  planId?: string;
  annualSavingsEstimate?: number;
}

/**
 * Luminosity Server-Driven UI Landing Page response model
 * (`com.urbanclap.urbanclap.core.luminosity.models.CategoryLandingPageResponseModel`)
 */
export interface CategoryLandingPageResponseModel {
  resolvedCategoryKey: string;
  categoryDislayName: string;
  category_questions_id?: string;
  is_luminosity_enabled: boolean;
  templates: Array<{
    type: string;
    items?: unknown[];
    data?: Record<string, unknown>;
  }>;
  next_cta?: NextCta;
  subscriptionDetail?: SubscriptionDetail;
  analyticsList?: Analytics[];
}

/**
 * Category Landing Page request body (`CategoryLandingPageBodyModel.kt`)
 */
export interface CategoryLandingPageBodyModel {
  category_key: string;
  city_key: string;
  location?: LocationContext;
  placeId?: string;
}

/**
 * Multi-lingual category name mappings
 */
export interface CategoryNameModel {
  en: string;
  hi?: string;
  ar?: string;
}

/**
 * Tax jurisdiction rule model (`TaxModel.java`)
 */
export interface TaxModel {
  taxPercentage: number;
  taxInclusive: boolean;
  taxLabel: string; // e.g. 'GST (18%)' or 'VAT (5%)'
  hsnCode?: string;
}

/**
 * Voucher / coupon configuration model
 */
export interface VoucherDetails {
  eligibleCoupons: string[];
  maxDiscountPercentage?: number;
  autoApplyCouponCode?: string;
}

/**
 * Scheduling frequency modes
 */
export type BookingFrequency = 'ONE_TIME' | 'WEEKLY' | 'BI_WEEKLY' | 'MONTHLY';

/**
 * Recurring booking state machine parameters (`ScheduledBookingContext.kt`)
 */
export interface ScheduledBookingContext {
  bookingId?: string;
  bookingTime?: string;
  startDate?: number;
  endDate?: number;
  optInId?: string;
  optedFrequency?: BookingFrequency | string;
  planId?: string;
  actionKey?: string;
  ctaActionKey?: string;
}

export interface ScheduledBookingsModel {
  isScheduledBookingAvailable: boolean;
  availableFrequencies: BookingFrequency[];
  discountPerFrequency?: Record<BookingFrequency, number>;
}

export type BookingType = 'INSTANT' | 'SCHEDULED' | 'RECURRING';

/**
 * Intake Questionnaire and Category Rules model
 * (`com.urbanclap.urbanclap.ucshared.models.CategoryQuestions`)
 */
export interface CategoryQuestions {
  category_key: string;
  categoryQuestionsId: string;
  title?: string;
  categoryNameModel?: CategoryNameModel;
  /** Minimum Order Value (MOV) floor in local currency subunits (e.g. 29900 = ₹299.00) */
  minimumBookingAmount: number;
  taxModel?: TaxModel;
  rateCardInfo?: RateCardModel;
  voucherDetails?: VoucherDetails;
  bookingType?: BookingType | string;
  budgetOptionCount?: number;
  defaultPrice?: PriceModel[];
  discount?: number;
  disPer?: number;
  revenue?: number;
  gsv?: number;
  happyHourCartModel?: HappyHourCartModel;
  scheduledBookingsModel?: ScheduledBookingsModel;
  scheduledBookingContext?: ScheduledBookingContext;
  provider_category_keys?: string[];
  isProviderPreferenceEnabled?: boolean;
}

// ============================================================================
// 4. TIER 3 (L3) — SERVICE PACKAGE MODELS
// ============================================================================

/**
 * Service duration unit enum
 */
export type DurationUnit = 'MINUTES' | 'HOURS' | 'DAYS';

/**
 * Service duration specification (`Duration.kt`)
 */
export interface Duration {
  value: number;
  unit: DurationUnit | string;
}

/**
 * Pricing model within `NewPackageItemModel` (`NewPackageItemModel$PriceModel`)
 */
export interface PriceModel {
  /** Realized selling price in local currency units */
  newPrice: number;
  /** Hex color for new price display (e.g. '#0F8A43') */
  newPriceColor?: string;
  /** MRP / strikethrough baseline pre-discount price */
  oldPrice?: number;
  /** Hex color for old price display (e.g. '#757575') */
  oldPriceColor?: string;
  /** Reduced price applicable during off-peak happy hour slots */
  happyHourPrice?: number | null;
  /** Unit clarification string (e.g. 'per AC', 'fixed visit fee') */
  priceInfoText?: string;
}

/**
 * Customer review metrics (`NewPackageItemModel$CustomerRatingsModel`)
 */
export interface CustomerRatingsModel {
  averageRatings: string; // e.g. "4.84"
  numRatings: string;     // e.g. "142K"
}

export interface RatingReviewItem {
  authorName: string;
  rating: number;
  comment: string;
  dateText?: string;
  verifiedBooking?: boolean;
}

/**
 * Interactive button state configuration (`SelectButtonModel.kt`)
 */
export type SelectionType = 'ADD' | 'SELECT' | 'MULTI_SELECT' | 'CUSTOMIZE';

export interface SelectButtonModel {
  selectionType: SelectionType | string;
  unSelectedText: string; // e.g. "Add"
  selectedText: string;   // e.g. "Added"
  disabledText?: string;  // e.g. "Sold Out"
  isDisabled: boolean;
}

/**
 * Service package classification subtype
 */
export type ServiceItemSubtype = 'ITEM' | 'CUSTOMIZE' | 'PACKAGE' | 'SUBSCRIPTION';

/**
 * Customization modal bottom sheet specification
 */
export type BottomSheetInfoSelectionType = 'SINGLE_SELECT' | 'MULTI_SELECT';

export interface BottomSheetInfoData {
  heading: string;
  subHeading?: string;
  selectionType: BottomSheetInfoSelectionType | string;
  variantUiInfos?: Variant[];
  addOnUiInfos?: AddOn[];
}

export interface BottomSheetInfo {
  type: string;
  data: BottomSheetInfoData;
}

/**
 * Core Tier 3 (L3) Service Package SKU model corresponding to
 * `com.urbanclap.urbanclap.ucshared.models.create_request.NewPackageItemModel`
 */
export interface NewPackageItemModel {
  /** Globally unique SKU identifier (cart database primary key) */
  uniqueItemId: string;
  /** Slug identifier within category namespace (e.g. 'foam_jet_service_split') */
  itemKey: string;
  /** Parent category slug foreign key */
  categoryKey?: string;
  /** Bundle grouping identifier if item is part of a combo */
  bundleId?: string | null;
  /** UC Care warranty plan ID */
  carePackagePlanId?: string | null;
  /** Service package headline title */
  title: string;
  /** Title color hex string (e.g. '#0F0F0F') */
  titleColor?: string;
  /** Summary subtitle */
  subtitle?: string;
  /** Service execution duration */
  duration: Duration;
  /** Price structure */
  price: PriceModel;
  /** Customer ratings */
  customerRatings?: CustomerRatingsModel;
  /** Testimonial reviews */
  ratingsAndReviews?: RatingReviewItem[];
  /** Selection button model */
  selectButtonModel: SelectButtonModel;
  /** Behavioral subtype */
  serviceItemSubtype: ServiceItemSubtype | string;
  /** Customization modal definition */
  bottomSheetInfo?: BottomSheetInfo;
  /** Dynamic pricing lookup model link */
  lookUpPriceModel?: LookUpPriceModel;
  /** Badge tags (e.g. ['BESTSELLER', 'ECO_FRIENDLY']) */
  tags?: string[];
  /** Savings callout text (e.g. 'Save ₹150') */
  saveText?: string;
  /** Savings badge icon */
  saveIcon?: PictureObject;
  /** Diagnostic fee indicator tag */
  paidTag?: string;
  /** Catalog IDs for filtering */
  filterCatalogList?: string[];
  /** Selected catalog IDs */
  selectedCatalogIds?: string[];
  /** Bundled complimentary service IDs */
  freeCatalogIds?: string[];
}

/**
 * Cart persistence wrapper corresponding to `PackageCartItem.java`
 */
export interface PackageCartItem {
  packageModel: NewPackageItemModel;
  quantity: number;
  sectionId: string;
  categoryKey: string;
  cityKey: string;
  isCustomized: boolean;
  selectedVariantId?: string;
  selectedAddOns?: Record<string, number>; // addOnId -> quantity
  metaDataJson?: string;
  updatedAt: number;
}

// ============================================================================
// 5. TIER 4 (L4) — VARIANTS & ADD-ONS
// ============================================================================

/**
 * Range price estimate for variable labor
 */
export interface EstimatedPriceData {
  minPrice: number;
  maxPrice: number;
  unitText?: string;
}

/**
 * Tier 4 (L4) Service Variant Details (`VariantDetails.kt`)
 */
export interface VariantDetails {
  name: string;                         // e.g. "Split AC (1 - 1.5 Ton)"
  description?: string;
  bullets?: string[];
  image?: PictureObject;
  rating?: number;
  review?: string;
  attributes?: Record<string, unknown>; // e.g. { tonnage: "1.5", type: "split" }
  estimatedPrice?: EstimatedPriceData;
  maxQuantity: number;                  // Maximum permissible per booking
  customerPreferenceAvailable?: boolean;
}

/**
 * Tier 4 (L4) Service Variant Pricing (`VariantPrices.kt`)
 */
export interface VariantPrices {
  currentPrice: number;
  strikedOffPrice: number;
}

/**
 * Tier 4 (L4) Service Variant entity (`Variant.kt`)
 */
export interface Variant {
  id?: string;
  details: VariantDetails;
  prices: VariantPrices;
}

/**
 * Tier 4 (L4) Service Add-On entity (`AddOnRecyclerView.kt`)
 */
export interface AddOn {
  addOnId: string;
  packageRefId: string;                 // References parent NewPackageItemModel.uniqueItemId
  title: string;                        // e.g. "Drain Pipe Replacement (1m)"
  description?: string;
  image?: PictureObject;
  price: number;
  maxQuantity: number;
  quantity?: number;
  isRequired?: boolean;
}

// ============================================================================
// 6. DYNAMIC PRICING & LOOKUP MODELS
// ============================================================================

/**
 * Dynamic pricing lookup contract corresponding to
 * `com.urbanclap.urbanclap.ucshared.models.create_request.LookUpPriceModel`
 */
export interface LookUpPriceModel {
  /** Promotional label (e.g. 'Combo Price Applied') */
  lookupText?: string;
  /** Realized calculated price in currency units */
  lookupPrice: number;
  /** True if price reflects a discount from MRP */
  isDiscounted: boolean;
  /** Combinatorial composite lookup key (e.g. 'ac_service:2|gas:1') */
  lookupKey: string;
}

/**
 * Catalog item pricing request payload
 */
export interface CatalogItemPricingRequest {
  refId: string;
  quantity: number;
  variantId?: string;
}

/**
 * RPC Request payload for dynamic price resolution
 * (`DynamicPackagePricingRequestModel.kt`)
 */
export interface DynamicPackagePricingRequestModel {
  categoryKey: string;
  cityKey: string;
  location?: LocationContext;
  catalogItemList: CatalogItemPricingRequest[];
}

/**
 * Catalog item pricing response payload
 */
export interface CatalogItemPricingResponse {
  refId: string;
  price: PriceModel;
}

/**
 * RPC Response payload with dynamically calculated prices
 * (`DynamicPackagePricingResponseModel.kt`)
 */
export interface DynamicPackagePricingResponseModel {
  catalogs: CatalogItemPricingResponse[];
}

/**
 * Dynamic pricing calculation strategy classification
 */
export type PricingStrategyType = 'STATIC' | 'STAGGERED' | 'TIERED_VOLUME';

export interface PricingConfigModel {
  strategyType: PricingStrategyType | string;
  volumeDiscountsEnabled: boolean;
  staggeredPriceMap?: Record<string, LookUpPriceModel>;
}

// ============================================================================
// 7. SURGE PRICING & HAPPY HOUR MODELS
// ============================================================================

/**
 * Day-level surge banner UI specification (`SurgeBannerDetailsModel.kt`)
 */
export interface SurgeBannerDetailsModel {
  headingText?: string;
  subHeadingText?: string;
  icon?: PictureObject;
  isVisible: boolean;
}

/**
 * Day-level surge icon UI specification (`SurgeIconDetails.kt`)
 */
export interface SurgeIconDetails {
  icon?: PictureObject;
  isVisible: boolean;
}

/**
 * Day-level surge indicators (`DayLevelSurgeDetailsModel.kt`)
 */
export interface DayLevelSurgeDetailsModel {
  surgeBannerDetails?: SurgeBannerDetailsModel;
  surgeIconDetails?: SurgeIconDetails;
}

/**
 * Surge charge classification
 */
export type SurgeType = 'SLOT_SURGE' | 'RAIN_SURGE' | 'DEMAND_SURGE' | 'FESTIVAL_SURGE';

/**
 * Transactional surge charge appended to order bills (`SurgeObject.java`)
 */
export interface SurgeObject {
  type: SurgeType | string;
  value: number; // In currency units (e.g. 100 for ₹100 fee)
  surgeText: {
    value: string; // e.g. "₹100 Surge Applied"
    color?: string; // e.g. "#D32F2F"
  };
  footerText?: string; // e.g. "100% of this fee goes directly to the partner"
  surgeIconDetails?: SurgeIconDetails;
}

/**
 * Off-peak happy hour discount parameters (`HappyHourCartModel.kt`)
 */
export interface HappyHourCartModel {
  subTitle: string; // e.g. "Book between 12 PM - 3 PM to save ₹100!"
  discountPercentage?: number;
  discountAmount?: number;
  activeWindowStart?: string; // "12:00"
  activeWindowEnd?: string;   // "15:00"
}

export interface HappyHourContext {
  happyHourId?: boolean;
}

export interface HappyHourSlotModel {
  slotId: string;
  timeWindow: string; // "12:00 PM - 01:00 PM"
  isHappyHour: boolean;
  discountValue: number;
}

// ============================================================================
// 8. TRANSPARENT RATE CARD MODELS
// ============================================================================

export interface CtaModel {
  title: string;
  isEnabled: boolean;
}

/**
 * Individual rate card row item (`RateCardRowItemModel.kt`)
 */
export interface RateCardRowItemModel {
  title: TextModel;
  description: TextModel;
  bullets?: TextModel[];
  backgroundColor?: string;
}

/**
 * Rate card section template (`RateCardTemplateData.kt`)
 */
export interface RateCardTemplateData {
  type?: string;
  title?: TextModel;
  description?: TextModel;
  subtitle?: string;
  items?: RateCardRowItemModel[];
}

/**
 * Top-level rate card model (`RateCardModel.kt`)
 */
export interface RateCardModel {
  rateCardType: string; // e.g. 'SPARE_PARTS' | 'LABOR_CHARGES'
  cta?: CtaModel;
  templates: RateCardTemplateData[];
}

export interface RateCardDisplayData {
  title?: string;
  cta?: CtaModel;
  rows: RateCardRowItemModel[];
}

// ============================================================================
// 9. SUPABASE DATABASE SCHEMA MAPPINGS
// ============================================================================

/**
 * Database row contract for `public.categories` table in Supabase
 */
export interface DbCategoryRow {
  id: string;
  keyname: string;
  display_name: string;
  display_text: string | null;
  color: string;
  font_name: string;
  order_index: number;
  gsv: number;
  thumbnail_url: string | null;
  aspect_ratio: number;
  cta: string | null;
  cta_text: string | null;
  description: string | null;
  offer_text: string | null;
  template_subtype: string;
  is_enable_fast_booking_flow: boolean;
  is_two_click_booking_enabled: boolean;
  is_single_page_qna_enabled: boolean;
  is_provider_preference_enabled: boolean;
  is_booking: boolean;
  is_luminosity_enabled: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * Insert payload for `public.categories`
 */
export type DbCategoryInsert = Omit<DbCategoryRow, 'id' | 'created_at' | 'updated_at'> & {
  id?: string;
};

/**
 * Database row contract for `public.service_packages` table in Supabase
 */
export interface DbServicePackageRow {
  id: string;
  category_id: string;
  item_key: string;
  title: string;
  title_color: string;
  subtitle: string | null;
  bundle_id: string | null;
  care_package_plan_id: string | null;
  duration_value: number;
  duration_unit: string;
  selling_price: number;
  mrp_price: number;
  happy_hour_price: number | null;
  price_info_text: string | null;
  average_ratings: number;
  num_ratings_count: number;
  selection_type: string;
  service_item_subtype: string;
  save_text: string | null;
  tags: string[];
  is_disabled: boolean;
  created_at: string;
  updated_at: string;
}

export type DbServicePackageInsert = Omit<DbServicePackageRow, 'id' | 'created_at' | 'updated_at'> & {
  id?: string;
};

/**
 * Database row contract for `public.package_variants` table in Supabase
 */
export interface DbPackageVariantRow {
  id: string;
  package_id: string;
  name: string;
  description: string | null;
  bullet_points: string[];
  image_url: string | null;
  rating: number;
  attributes: Record<string, unknown>;
  current_price: number;
  striked_off_price: number;
  max_quantity: number;
  customer_preference_available: boolean;
  created_at: string;
}

export type DbPackageVariantInsert = Omit<DbPackageVariantRow, 'id' | 'created_at'> & {
  id?: string;
};

/**
 * Database row contract for `public.package_add_ons` table in Supabase
 */
export interface DbPackageAddOnRow {
  id: string;
  package_id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  price: number;
  max_quantity: number;
  is_required: boolean;
  created_at: string;
}

export type DbPackageAddOnInsert = Omit<DbPackageAddOnRow, 'id' | 'created_at'> & {
  id?: string;
};

// ============================================================================
// 10. NEXT.JS FRONTEND STATE & STORE INTERFACES
// ============================================================================

/**
 * Active category horizontal jump tab
 */
export interface CategoryHorizontalTab {
  keyname: string;
  displayName: string;
  isActive: boolean;
  badgeText?: string;
}

/**
 * Reactive cart state mirror for Next.js catalogue UI
 */
export interface ActiveCartState {
  items: Record<string, PackageCartItem>; // uniqueItemId -> PackageCartItem
  activeCategoryKey: string | null;
  activeCityKey: string;
  subtotal: number;
  originalTotal: number;
  savingsTotal: number;
  surgeCharge: SurgeObject | null;
  happyHourApplied: boolean;
  minimumBookingAmount: number;
  isUnderMinimumOrderValue: boolean;
}

/**
 * Global catalogue store contract
 */
export interface CatalogueState {
  categories: Category[];
  activeCategory: Category | null;
  packages: Record<string, NewPackageItemModel[]>; // categoryKey -> packages
  activeTabKey: string;
  cart: ActiveCartState;
  isLoading: boolean;
  error: string | null;
}
