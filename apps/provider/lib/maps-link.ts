export function mapsDirectionsHref(
  lat: number | string,
  lng: number | string,
  ua?: string | null,
): string {
  if (ua && /iPhone|iPad|iPod/.test(ua)) {
    return `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=d`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}
