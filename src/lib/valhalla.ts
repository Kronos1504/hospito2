import "server-only";

/** Keyless public Valhalla server (open-source routing engine, OSM data). */

export const valhallaBase = () =>
  process.env.VALHALLA_BASE_URL ?? "https://valhalla1.openstreetmap.de";

type ValhallaInit = { timeoutMs: number; revalidate?: number };

/** GET a Valhalla endpoint with its JSON request encoded in the query string. */
export async function valhallaGet<T>(
  path: string,
  body: unknown,
  { timeoutMs, revalidate }: ValhallaInit,
): Promise<T | null> {
  try {
    const url = `${valhallaBase()}/${path}?json=${encodeURIComponent(JSON.stringify(body))}`;
    const res = await fetch(url, {
      ...(revalidate !== undefined ? { next: { revalidate } } : { cache: "no-store" }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type IsochroneJson = { features?: Array<{ geometry?: { coordinates?: unknown } }> };

/** Outer ring [lon, lat][] of the first Valhalla isochrone polygon. */
export function parseValhallaIsochrone(json: IsochroneJson | null): [number, number][] | null {
  const coords = json?.features?.[0]?.geometry?.coordinates;
  if (!Array.isArray(coords)) return null;
  const ring: unknown = coords[0];
  if (!Array.isArray(ring) || ring.length < 3) return null;
  const points = ring.filter(
    (p): p is [number, number] =>
      Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]),
  );
  if (points.length < 3) return null;
  const [fx, fy] = points[0];
  const [lx, ly] = points[points.length - 1];
  const closed = fx === lx && fy === ly ? points : [...points, points[0]];
  return closed as [number, number][];
}
