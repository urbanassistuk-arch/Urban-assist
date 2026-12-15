export { createBrowser, getSupabaseBrowser } from './client/browser';
// Re-export the canonical factory from ./server — src/client/server.ts was a
// byte-identical duplicate (flagged in the 2026-08-07 hardening audit as a
// surface a future security edit could miss half of) and is now deleted.
export { createServer, getSupabaseServer } from './server';
export { createServiceRole } from './client/service-role';
export { readPublicEnv } from './client/env';
export { readServerEnv } from './server-env';
export { OWN_PROFILE_COLUMNS, PUBLIC_PROVIDER_COLUMNS, SESSION_PROFILE_COLUMNS, PRIVATE_PROFILE_COLUMNS, getOwnProfile } from './profile-columns';
export type { Database, Json } from './types/generated';
export type {
  Profile, Address, ServiceCategory, ProviderService,
  Booking, BookingOffer, Payment, Review, Message,
  SupportTicket, ProviderDocument,
  UserRole, BookingStatus, OfferStatus, PaymentMethod,
  PaymentStatus, KycStatus, ReviewDirection, TicketStatus,
} from './types';
