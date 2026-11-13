/**
 * Urban Company API Payload & Contract Types
 * Reverse-engineered from Android package `com.urbanclap.urbanclap` (v7.6.90, code 729)
 *
 * This file defines the exhaustive TypeScript schemas for:
 * 1. Standard Response & Error Envelopes
 * 2. Routing, Multi-Tenancy & Geography Contracts
 * 3. Growth & Discovery Gateway (`/v2/growth`)
 * 4. Customer Journey, Cart & Checkout Gateways
 * 5. Slots, Capacity & Recurring Scheduling Gateways (`/v2/marketplace/capacityOrionPL`)
 * 6. Monetization & Payment Gateways (`/v2/monet`)
 * 7. Booking & Delivery/Fulfillment Gateways (`/v2/marketplace/booking`, `/v2/delivery`)
 * 8. Server-Driven UI (SDUI / Nebula) Widget and Datastore Contracts
 */

// ============================================================================
// 1. STANDARD API RESPONSE & ERROR ENVELOPES
// ============================================================================

export interface ApiSuccessEnvelope<T> {
  data: T;
  message?: string;
}

export interface ApiErrorDetails {
  retryable?: boolean;
  suggestedAction?: string;
  fieldErrors?: Record<string, string[]>;
  debugInfo?: string;
}

export interface ApiErrorEnvelope {
  code: string;
  message: string;
  errorDetails?: ApiErrorDetails;
}

export type ApiResponse<T> =
  | {
      isError: false;
      success: ApiSuccessEnvelope<T>;
      error?: never;
    }
  | {
      isError: true;
      success?: never;
      error: ApiErrorEnvelope;
    };

// ============================================================================
// 2. ROUTING, MULTI-TENANCY & GEOGRAPHY CONTRACTS
// ============================================================================

export type PageType = 'NATIVE' | 'REACT_NATIVE' | 'WEB_VIEW';

export interface RouteParamDefinition {
  key: string;
  type: 'string' | 'boolean' | 'number';
  required: boolean;
  description: string;
  configurableValue: boolean;
}

export interface RouteConfigDefinition {
  route: string;
  isAuthenticationRequired: boolean;
  isLocationRequired: boolean;
  pageType: PageType;
  alias: string;
  params: RouteParamDefinition[];
}

export type BrandFlavour = 'urbanCompany' | 'yammak';

export interface FlavourBuildConfig {
  BRAND_CONFIG: BrandFlavour;
  DEEPLINK_BASE_URL: string;
  ONE_LINK_DOMAIN: string;
  ENABLE_RN_PROFILE_SCREEN: boolean;
  PACKAGE_ID: string;
  CLEVER_TAP_ACCOUNT_ID: string;
  MOENGAGE_APP_ID: string;
  MOENGAGE_DATA_CENTER: string;
  CLEVER_TAP_TOKEN: string;
}

export interface CityLocationMapping {
  lat: number;
  long: number;
  details?: string;
  google_place_id?: string;
}

export interface CityConfig {
  is_live: boolean;
  regex_key: string;
  name: string;
  key: string;
  seo_city_key: string;
  customer_city: string;
  state: string;
  country_key: string;
  country_id: string;
  country_name: string;
  postal_code: string;
  is_hindi_city?: boolean;
  timezone: string;
  location_mapping: CityLocationMapping;
  bounds: [minLat: number, minLng: number, maxLat: number, maxLng: number];
  subcities?: string[];
  url_name?: string;
  offices?: string[];
}

export interface CountryConfig {
  is_country_live: boolean;
  isd_code: string;
  isd_code_int: number;
  phone_validation: {
    number_length: number[];
  };
  country_key: string;
  country_id: string;
  iso_code: string;
  country_name: string;
  distance_unit: 'Km' | 'Miles';
  display_name: string;
  google_country_filter: string;
  locale: string;
  currency_code: string;
  currency_code_symbol: string;
  tz: string;
  login_sources: Array<{
    name: 'otp' | 'otp_without_email' | 'truecaller' | 'otp_with_email';
    skip_email: boolean;
    skip_name: boolean;
  }>;
}

// ============================================================================
// 3. GROWTH & DISCOVERY GATEWAY (`/v2/growth`)
// ============================================================================

export interface LoginOrSignupRequest {
  phoneNumber: string;
  countryCode: string;
  source?: string;
  referralCode?: string;
  truecallerPayload?: string;
}

export interface LoginOrSignupResponse {
  isExistingUser: boolean;
  userId?: string;
  otpLength: number;
  otpTimeoutSeconds: number;
  authToken?: string;
}

export interface GenerateOtpRequest {
  phoneNumber: string;
  countryCode: string;
  resendType?: 'SMS' | 'WHATSAPP' | 'VOICE';
}

export interface GenerateOtpResponse {
  success: boolean;
  retryAfterSeconds: number;
}

export interface VerifyOtpRequest {
  phoneNumber: string;
  countryCode: string;
  otp: string;
}

export interface VerifyOtpResponse {
  authToken: string;
  refreshToken: string;
  userId: string;
  name?: string;
  email?: string;
  isProfileComplete: boolean;
}

export interface CategoryNavigationItem {
  id: string;
  key: string;
  name: string;
  iconUrl: string;
  deeplink: string;
  badge?: string;
  hasChildren: boolean;
  children?: CategoryNavigationItem[];
}

export interface CategoryNavigationScreenRequest {
  cityKey: string;
  tabKey?: string;
}

export interface CategoryNavigationScreenResponse {
  categories: CategoryNavigationItem[];
  banners: Array<{
    bannerId: string;
    imageUrl: string;
    targetRoute: string;
  }>;
}

export interface DiscoveryScreenRequest {
  cityKey: string;
  query?: string;
}

export interface DiscoveryScreenResponse {
  trendingSearches: string[];
  recentSearches: string[];
  recommendedCategories: CategoryNavigationItem[];
}

// ============================================================================
// 4. CUSTOMER JOURNEY, CART & CHECKOUT GATEWAYS
// ============================================================================

export interface InitiateJourneyRequest {
  categoryKey: string;
  cityKey: string;
  source?: string;
  referralCode?: string;
  draftOrderId?: string;
}

export interface InitiateJourneyResponse {
  draftOrderId: string;
  categoryKey: string;
  cityKey: string;
  cartItemCount: number;
  totalAmount: number;
}

export interface ServiceVariant {
  id: string;
  name: string;
  description?: string;
  price: number;
  discountedPrice?: number;
  durationMinutes: number;
  isDefault: boolean;
  sku: string;
}

export interface ServiceAddOn {
  id: string;
  name: string;
  price: number;
  description?: string;
  iconUrl?: string;
}

export interface ServicePackage {
  id: string;
  packageKey: string;
  title: string;
  rating: number;
  reviewCount: number;
  price: number;
  originalPrice?: number;
  discountPercentage?: number;
  durationMinutes: number;
  description: string;
  inclusions: string[];
  exclusions: string[];
  variants: ServiceVariant[];
  addOns: ServiceAddOn[];
  imageUrl: string;
  isCustomizable: boolean;
}

export interface LoadGroupRequest {
  groupName: string;
  category: string;
  city: string;
  draftOrderId?: string;
  tab_key?: string;
}

export interface LoadGroupResponse {
  groupName: string;
  title: string;
  packages: ServicePackage[];
}

export interface GetMinifiedListingPageRequest {
  categoryKey: string;
  cityKey: string;
  tabKey?: string;
  draftOrderId?: string;
}

export interface CartItem {
  packageId: string;
  packageKey: string;
  variantId?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  selectedAddOns?: string[];
  customAnswers?: Record<string, string>;
}

export interface CartSummary {
  itemTotal: number;
  taxesAndFee: number;
  surgeFee: number;
  discountAmount: number;
  creditsApplied: number;
  tipAmount: number;
  grandTotal: number;
  currencySymbol: string;
}

export interface GetPersistentCartRequest {
  cityKey: string;
  draftOrderId?: string;
}

export interface GetPersistentCartResponse {
  draftOrderId: string;
  items: CartItem[];
  summary: CartSummary;
  appliedCoupon?: string;
  selectedAddressId?: string;
  selectedSlot?: {
    slotId: string;
    slotDate: string;
    timeString: string;
  };
}

export interface UpdatePackageSelectionRequest {
  draftOrderId: string;
  packageId: string;
  variantId?: string;
  quantity: number;
  action: 'ADD' | 'REMOVE' | 'UPDATE';
  addOnIds?: string[];
}

export interface UpdatePackageSelectionResponse {
  draftOrderId: string;
  updatedItems: CartItem[];
  summary: CartSummary;
}

export interface UpdateAddressInDraftOrderRequest {
  draftOrderId: string;
  addressId: string;
}

export interface UpdateAddressInDraftOrderResponse {
  draftOrderId: string;
  addressId: string;
  isServiceable: boolean;
  serviceableCityKey: string;
}

export interface CouponModel {
  code: string;
  title: string;
  description: string;
  discountAmount: number;
  isApplicable: boolean;
  rejectionReason?: string;
  expiryDate: string;
  isUcPlusExclusive: boolean;
}

export interface GetActiveCouponsAndOffersRequest {
  draftOrderId: string;
  categoryKey: string;
  cartAmount: number;
}

export interface GetActiveCouponsAndOffersResponse {
  coupons: CouponModel[];
  ucPlusDiscountProposal?: {
    savingAmount: number;
    membershipPlanPrice: number;
  };
}

export interface UpdateCouponRequest {
  draftOrderId: string;
  couponCode: string;
  action: 'APPLY' | 'REMOVE';
}

export interface UpdateCouponResponse {
  draftOrderId: string;
  appliedCoupon?: CouponModel;
  newSummary: CartSummary;
}

export interface UpdateCreditsRequest {
  draftOrderId: string;
  useCredits: boolean;
}

export interface UpdateCreditsResponse {
  draftOrderId: string;
  creditsApplied: number;
  newSummary: CartSummary;
}

export interface ValidateCouponForCheckoutRequest {
  draftOrderId: string;
  couponCode: string;
}

export interface ValidateCouponForCheckoutResponse {
  isValid: boolean;
  message?: string;
  discountAmount: number;
}

export interface InitiateCheckoutOrderRequest {
  draftOrderId: string;
  returnUrl?: string;
}

export interface InitiateCheckoutOrderResponse {
  orderId: string;
  draftOrderId: string;
  payableAmount: number;
  currency: string;
  requiresPayment: boolean;
  status: 'PENDING_PAYMENT' | 'CONFIRMED';
}

export interface AddTipForRequestInCheckoutSystemRequest {
  draftOrderId: string;
  tipAmount: number;
}

export interface AddTipForRequestInCheckoutSystemResponse {
  draftOrderId: string;
  tipAmount: number;
  newGrandTotal: number;
}

// ============================================================================
// 5. SLOTS, CAPACITY & RECURRING SCHEDULING GATEWAYS
// ============================================================================

export interface SlotWindow {
  slotId: string;
  startTime: string;
  endTime: string;
  timeString: string;
  isAvailable: boolean;
  surgeFee: number;
  discount: number;
  badge?: string;
}

export interface SlotDay {
  date: string;
  dayName: string;
  dayNumber: string;
  isAvailable: boolean;
  badge?: string;
  windows: {
    morning: SlotWindow[];
    afternoon: SlotWindow[];
    evening: SlotWindow[];
  };
}

export interface GetCheckoutSlotPageRequest {
  draftOrderId: string;
  categoryKey: string;
  cityKey: string;
  selectedDate?: string;
}

export interface IsSlotAvailableAtCheckoutRequest {
  draftOrderId: string;
  slotId: string;
  date: string;
}

export interface IsSlotAvailableAtCheckoutResponse {
  isAvailable: boolean;
  slotId: string;
  date: string;
  surgeFee: number;
}

export interface GetPaginatedSlotsAvailabilityRequest {
  draftOrderId: string;
  startDate: string;
  endDate: string;
}

export interface GetPaginatedSlotsAvailabilityResponse {
  dates: SlotDay[];
}

export interface UpdateSlotRequest {
  draftOrderId: string;
  slotId: string;
  slotDate: string;
  timeSlotString: string;
}

export interface UpdateSlotResponse {
  draftOrderId: string;
  slotId: string;
  slotDate: string;
  timeSlotString: string;
  surgeFeeAdded: number;
}

export interface RecurringFrequencySchedule {
  frequency: 'WEEKLY' | 'BI_WEEKLY' | 'MONTHLY';
  preferredDayOfWeek: number;
  preferredTimeSlot: string;
  recurringDiscountPercentage: number;
}

// ============================================================================
// 6. MONETIZATION & PAYMENT GATEWAYS (`/v2/monet`)
// ============================================================================

export type PaymentMethodType =
  | 'UPI_INTENT'
  | 'UPI_COLLECT'
  | 'SAVED_CARD'
  | 'NEW_CARD'
  | 'NETBANKING'
  | 'WALLET'
  | 'PAY_LATER'
  | 'CASH_AFTER_SERVICE';

export interface PaymentOptionItem {
  id: string;
  methodType: PaymentMethodType;
  title: string;
  subtitle?: string;
  iconUrl: string;
  isEnabled: boolean;
  disabledReason?: string;
  extraCharges?: number;
  offers?: string[];
}

export interface GetPaymentOptionsScreenRequest {
  orderId: string;
  amount: number;
  currency: string;
  isPostPricing?: boolean;
}

export interface GetPaymentOptionsScreenResponse {
  orderId: string;
  payableAmount: number;
  currency: string;
  paymentOptions: PaymentOptionItem[];
  defaultSelectedOptionId?: string;
  walletBalanceAvailable: number;
}

export interface JuspayHyperPayPayload {
  orderId: string;
  clientId: string;
  merchantId: string;
  customerPhone: string;
  customerEmail?: string;
  signature: string;
  signaturePayload: string;
  action: 'paymentPage' | 'upiTxn';
}

export interface InitiateMonetPaymentRequest {
  orderId: string;
  paymentMethod: PaymentMethodType;
  amount: number;
  paymentInstrumentId?: string;
  vpa?: string;
}

export interface InitiateMonetPaymentResponse {
  orderId: string;
  transactionId: string;
  paymentMethod: PaymentMethodType;
  status: 'PENDING' | 'SUCCESS' | 'ACTION_REQUIRED';
  juspayPayload?: JuspayHyperPayPayload;
  redirectUrl?: string;
}

export interface CheckPaymentRequest {
  orderId: string;
  paymentId: string;
}

export interface CheckPaymentResponse {
  orderId: string;
  paymentId: string;
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  txnTime: string;
  paymentMethod: PaymentMethodType;
}

export interface ConfirmPaymentRequest {
  orderId: string;
  transactionId: string;
  gatewayResponseSignature: string;
}

export interface ConfirmPaymentResponse {
  bookingId: string;
  orderId: string;
  isPaymentConfirmed: boolean;
  status: 'CONFIRMED';
}

export interface GetWalletBalanceResponse {
  userId: string;
  balance: number;
  currency: string;
  currencySymbol: string;
  expiringCredits?: number;
  expiryDate?: string;
}

export interface DownloadInvoiceRequest {
  bookingId: string;
  orderId: string;
}

export interface DownloadInvoiceResponse {
  invoiceUrl: string;
  invoiceNumber: string;
  issuedAt: string;
}

// ============================================================================
// 7. BOOKINGS & FULFILLMENT GATEWAYS (`/v2/marketplace`, `/v2/delivery`)
// ============================================================================

export type BookingStatus =
  | 'REQUESTED'
  | 'CONFIRMED'
  | 'RESCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export interface PartnerDetail {
  partnerId: string;
  name: string;
  photoUrl: string;
  rating: number;
  totalJobsServed: number;
  vaccinated: boolean;
  maskedPhone?: string;
  currentLocation?: {
    lat: number;
    lng: number;
    bearing: number;
    lastUpdatedAt: string;
  };
}

export interface BookingSummary {
  bookingId: string;
  requestId: string;
  categoryKey: string;
  categoryName: string;
  status: BookingStatus;
  scheduledDate: string;
  scheduledTimeWindow: string;
  totalAmount: number;
  items: Array<{
    title: string;
    quantity: number;
    price: number;
  }>;
  assignedPartner?: PartnerDetail;
  cancellationAllowed: boolean;
  rescheduleAllowed: boolean;
}

export interface GetBookingsListRequest {
  statusFilter?: BookingStatus[];
  page: number;
  pageSize: number;
}

export interface GetBookingsListResponse {
  bookings: BookingSummary[];
  totalCount: number;
  hasMore: boolean;
}

export interface GetBookingPageDataRequest {
  bookingId: string;
  requestId?: string;
}

export interface RescheduleBookingRequest {
  bookingId: string;
  newSlotId: string;
  newSlotDate: string;
  reasonId?: string;
}

export interface RescheduleBookingResponse {
  bookingId: string;
  status: 'RESCHEDULED';
  newScheduledDate: string;
  newScheduledTime: string;
}

export interface CancelBookingRequest {
  bookingId: string;
  reasonId: string;
  reasonComment?: string;
}

export interface CancelBookingResponse {
  bookingId: string;
  status: 'CANCELLED';
  cancellationFeeApplied: number;
  refundInitiated: number;
}

export interface GetCancellationPolicyBottomSheetDataRequest {
  bookingId: string;
  categoryKey?: string;
}

export interface GetCancellationPolicyBottomSheetDataResponse {
  freeCancellationDeadline: string;
  standardCancellationFee: number;
  rules: string[];
}

export interface GetBookingPostRequestPageRequest {
  requestId: string;
}

export interface GetMapUpdatesRequest {
  requestId: string;
  providerId: string;
}

export interface GetMapUpdatesResponse {
  requestId: string;
  providerLocation: {
    lat: number;
    lng: number;
    bearing: number;
  };
  etaMinutes: number;
  distanceMeters: number;
}

export interface ProofOfWorkItem {
  id: string;
  stage: 'BEFORE_WORK' | 'AFTER_WORK';
  imageUrl: string;
  timestamp: string;
  caption?: string;
}

export interface GetProofOfWorkScreenResponse {
  requestId: string;
  proofs: ProofOfWorkItem[];
  partnerNotes?: string;
}

export interface PerformHandshakeActionRequest {
  requestId: string;
  action: 'ACCEPT' | 'REJECT';
  revisedAmount?: number;
  otp?: string;
}

export interface PerformHandshakeActionResponse {
  requestId: string;
  isHandshakeCompleted: boolean;
  newPayableAmount: number;
}

// ============================================================================
// 8. SERVER-DRIVEN UI (SDUI / NEBULA) CONTRACTS
// ============================================================================

export type NebulaLayoutType =
  | 'BASE_LAYOUT'
  | 'HEADER_LAYOUT'
  | 'GRID_LAYOUT'
  | 'CENTERLAYOUTS';

export type NebulaSectionType =
  | 'FullWidthItemType'
  | 'ScrollStack'
  | 'GridSection';

export type NebulaWidgetType =
  | 'ADS_PRIMARY_WIDGET'
  | 'ADS_SECONDARY_WIDGET'
  | 'ADS_L2_WIDGET'
  | 'ADS_L3_WIDGET'
  | 'BOLT_WIDGET'
  | 'SAVE_CARD_CURRENT_VALUE_BOLT_WIDGET'
  | 'CUSTOMIZATION_WIDGET'
  | 'UPDATE_CUSTOMIZATION_WIDGET'
  | 'PACKAGE_CARD_WIDGET'
  | 'PACKAGE_FULL_WIDTH_CARD'
  | 'REQUEST_STATE_WIDGET'
  | 'CLOSE_HOMESCREEN_REQUEST_STATE_WIDGET'
  | 'LAZY_LOADER_WIDGET'
  | 'CONCIERGE_ENTRY_WIDGET'
  | 'CALL_FAB_WIDGET_TYPE'
  | 'ADDRESS_AND_PROFILE_BAR_WIDGET_ID'
  | 'AI_SUGGESTIONS_CARD'
  | 'PRO_CARD'
  | 'SUBSCRIPTION_CARD'
  | 'APPLY_COUPON_CARD';

export type ShimmerLayoutType =
  | 'MINIFIED_LISTING_SHIMMER_LAYOUT'
  | 'COUPONS_AND_OFFERS_V2_SHIMMER_LAYOUT'
  | 'BPR_DWEB_SHIMMER_LAYOUT'
  | 'ADD_TIP_SHEET_SHIMMER_LAYOUT'
  | 'POLICY_BOTTOM_SHEET_SHIMMER_LAYOUT'
  | 'EDITABLE_PACKAGE_SCREEN_LAYOUT'
  | 'SLOT_PICKER_SHIMMER_LAYOUT';

export interface NebulaWidgetReference {
  widgetId: string;
  widgetType: NebulaWidgetType;
  dataStorePath: string;
  visibleCondition?: string;
}

export interface NebulaSection {
  id: string;
  type: NebulaSectionType;
  horizontalAlignment?: 'LEFT' | 'CENTER' | 'RIGHT' | 'SPACE_BETWEEN';
  widgets: NebulaWidgetReference[];
}

export interface NebulaLayout {
  id: string;
  type: NebulaLayoutType;
  shimmerLayout?: ShimmerLayoutType;
  sections: NebulaSection[];
}

export interface NebulaPageMetadata {
  title?: string;
  showBackButton?: boolean;
  screenAlias?: string;
  screenType?: string;
  analyticsEventName?: string;
}

export interface PageLoaderResponse<TDataStore = Record<string, unknown>> {
  isError: false;
  success: {
    data: {
      pageMetadata: NebulaPageMetadata;
      layout: NebulaLayout;
      dataStore: TDataStore;
    };
    message?: string;
  };
}
