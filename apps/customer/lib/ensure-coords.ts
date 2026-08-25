/**
 * Coordinates for an address, fetched only when we don't already have them.
 *
 * Addresses are inserted straight from the browser (no API route in the path),
 * so there is no server hop to geocode at. `lookup()` sets coords when the
 * customer presses Find — both "enter it manually" buttons skip it, and a valid
 * UK postcode was inserting with null lat/lng. Matching then scored that booking
 * against a hardcoded London fallback instead of the customer.
 *
 * ponytail: lives here rather than inline in address-form so it can be tested
 * without jsdom and a mocked supabase client. Same endpoint the Find button
 * uses; it is Redis-cached, so the extra call is usually free.
 */
export async function ensureCoords(
  postcode: string,
  lat: number | null,
  lng: number | null,
  fetchFn: typeof fetch = fetch,
): Promise<{ lat: number; lng: number }> {
  if (lat != null && lng != null) return { lat, lng };

  const res = await fetchFn(`/api/postcode/${encodeURIComponent(postcode)}`);
  if (!res.ok) {
    throw new Error('We could not find that postcode. Check it and try again.');
  }
  const body = await res.json();
  if (typeof body?.lat !== 'number' || typeof body?.lng !== 'number') {
    throw new Error('We could not find that postcode. Check it and try again.');
  }
  return { lat: body.lat, lng: body.lng };
}
