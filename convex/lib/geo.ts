export type LonLat = [number, number];

export function haversineM(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const R = 6_371_000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Ray casting on a GeoJSON MultiPolygon ([polygon][ring][lon, lat]). */
export function pointInMultiPolygon(
  lon: number,
  lat: number,
  multiPolygon: unknown,
): boolean {
  const polygons = multiPolygon as LonLat[][][] | null;
  if (!Array.isArray(polygons)) return false;
  for (const polygon of polygons) {
    if (!Array.isArray(polygon) || polygon.length === 0) continue;
    const outer = polygon[0];
    if (!Array.isArray(outer)) continue;
    if (!pointInRing(lon, lat, outer)) continue;
    let inHole = false;
    for (let i = 1; i < polygon.length; i++) {
      if (pointInRing(lon, lat, polygon[i])) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
}

function pointInRing(lon: number, lat: number, ring: LonLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function nearest<T extends { lat: number; lon: number }>(
  origin: { lat: number; lon: number },
  rows: T[],
): { row: T; distanceM: number } | null {
  let best: { row: T; distanceM: number } | null = null;
  for (const row of rows) {
    const distanceM = haversineM(origin, row);
    if (!best || distanceM < best.distanceM) best = { row, distanceM };
  }
  return best;
}
