import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { durationLabel, OFFER_TTL_LABEL, OFFER_TTL_SECONDS } from './constants';

// Finding 1: OFFER_TTL has two values — 600s here (the one every customer/provider
// surface renders) and 90s inside supabase/functions/match-cascade (the undeployed
// re-routing tick). constants.ts documents why: short offers died silently before the
// cascade tick existed, so 600 is canonical until that function actually ships.
//
// This test cannot know deployment state, so it encodes the documented exception
// precisely: the pair (600, 90) is tolerated; ANY other combination — a third value,
// a bump on either side, or re-introducing drift after unification — fails and points
// at the decision that must be confronted first.
function matchCascadeTtl(): number | null {
  try {
    const src = readFileSync('supabase/functions/match-cascade/index.ts', 'utf8');
    const parsed = Number(src.match(/^const OFFER_TTL = (\d+);/m)?.[1] ?? NaN);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

describe('OFFER_TTL invariant', () => {
  it('keeps the user-facing TTL at the documented 600s / "10 minutes"', () => {
    expect(OFFER_TTL_SECONDS).toBe(600);
    expect(OFFER_TTL_LABEL).toBe(durationLabel(OFFER_TTL_SECONDS));
    expect(OFFER_TTL_LABEL).toBe('10 minutes');
  });

  it('fails loudly if either TTL copy moves without confronting Finding 1', () => {
    const cascade = matchCascadeTtl();
    if (cascade === null) return;

    const unified = OFFER_TTL_SECONDS === cascade;
    // The single sanctioned exception while match-cascade is undeployed.
    const documentedException = OFFER_TTL_SECONDS === 600 && cascade === 90;

    expect(
      unified || documentedException,
      `OFFER_TTL drifted to an undocumented value: packages/utils/src/constants.ts says ` +
        `${OFFER_TTL_SECONDS}s, match-cascade says ${cascade}s. Either unify them or ` +
        'extend the documented exception consciously (Finding 1).',
    ).toBe(true);
  });
});
