import { describe, it, expect } from 'vitest';
import { mapsDirectionsHref } from './maps-link';

describe('mapsDirectionsHref', () => {
  const lat = 51.5;
  const lng = -0.1;

  it('returns Apple Maps URL for iOS user agents', () => {
    const iphoneUA =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    expect(mapsDirectionsHref(lat, lng, iphoneUA)).toBe(
      'https://maps.apple.com/?daddr=51.5,-0.1&dirflg=d',
    );

    const ipadUA =
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    expect(mapsDirectionsHref(lat, lng, ipadUA)).toBe(
      'https://maps.apple.com/?daddr=51.5,-0.1&dirflg=d',
    );

    const ipodUA =
      'Mozilla/5.0 (iPod touch; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15';
    expect(mapsDirectionsHref(lat, lng, ipodUA)).toBe(
      'https://maps.apple.com/?daddr=51.5,-0.1&dirflg=d',
    );
  });

  it('returns Google Maps URL with destination=lat,lng for other platforms or undefined UA', () => {
    const androidUA =
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
    expect(mapsDirectionsHref(lat, lng, androidUA)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=51.5,-0.1&travelmode=driving',
    );

    const desktopMacUA =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    expect(mapsDirectionsHref(lat, lng, desktopMacUA)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=51.5,-0.1&travelmode=driving',
    );

    expect(mapsDirectionsHref(lat, lng)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=51.5,-0.1&travelmode=driving',
    );
    expect(mapsDirectionsHref(lat, lng, null)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=51.5,-0.1&travelmode=driving',
    );
  });
});
