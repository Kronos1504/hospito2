/**
 * Pure geospatial helpers. No server-only imports, so they are safe to unit test
 * and to use from either side of the boundary.
 */

/** Great-circle distance in kilometres. */
export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Rough road-network estimate used only when the router is unreachable.
 * Labelled "estimate" in the UI; never presented as a routed ETA.
 */
export function estimateMinutes(km: number, citySpeedKmh = 22) {
  return Math.max(2, Math.round((km * 1.35 * 60) / citySpeedKmh));
}
