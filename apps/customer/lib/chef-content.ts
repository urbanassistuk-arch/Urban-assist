// Founder-supplied trust content for the Chef on Demand landing page
// (docs/chef-mobile-ui-improvements.md §1B, §1C — content checklist in §9).
//
// HONEST-V1 RULE: these arrays stay EMPTY until real chefs and real customer
// reviews exist. The landing-page sections that read them render nothing
// while they are empty — we never ship fabricated people, ratings, photos or
// review copy to customers. When the first real content lands, fill these in
// and the sections appear with zero code changes.

export interface ChefReviewQuote {
  quote: string;
  author: string; // e.g. "Anindya G., Salt Lake"
}

export interface ChefProfile {
  name: string; // e.g. "Chef Rahul"
  photo: string; // /images/chefs/…  (real photo, with consent)
  rating: number; // from real completed events only
  specialty: string; // e.g. "Bengali specialist"
  partiesCooked: number; // real count
  reviews: ChefReviewQuote[]; // 2–3 real customer quotes
}

export interface CustomerReview {
  rating: number; // 1–5
  quote: string;
  author: string; // e.g. "Anindya G., Salt Lake"
  photo?: string; // real dish/party photo if the customer shared one
}

export const CHEF_PROFILES: ChefProfile[] = [];

export const CHEF_REVIEWS: CustomerReview[] = [];
