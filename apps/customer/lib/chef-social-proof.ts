import { unstable_cache } from 'next/cache';
import { createAnonServer } from '@urban-assist/db/server';

export interface SocialProofBooking {
  guest_count: number;
  cuisine: string[];
  time_slot: string;
  booked_at: string;
}

export interface ChefSocialProof {
  recent: SocialProofBooking[];
  weekCount: number;
}

const EMPTY: ChefSocialProof = { recent: [], weekCount: 0 };

// Anonymized aggregates from a security definer RPC (customers can't read
// other customers' rows directly). Anon client — unstable_cache forbids
// cookies() — and a 60s TTL keeps the bar feeling live without hammering
// the function on every request.
export const getChefSocialProof = unstable_cache(
  async (): Promise<ChefSocialProof> => {
    try {
      const db = createAnonServer();
      const { data, error } = await db.rpc('chef_social_proof');
      if (error || !data) return EMPTY;
      return {
        recent: Array.isArray(data.recent) ? data.recent : [],
        weekCount: typeof data.week_count === 'number' ? data.week_count : 0,
      };
    } catch {
      return EMPTY;
    }
  },
  ['chef-social-proof'],
  { revalidate: 60, tags: ['chef-social-proof'] },
);
