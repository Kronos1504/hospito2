import "server-only";

/** Synchronous TomTom Matrix Routing v2: one live-traffic ETA call for all candidates. */

export type MatrixPoint = { lat: number; lon: number };
export type MatrixCell = { distanceM: number; durationS: number } | null;

type MatrixResponse = {
  data?: Array<{
    destinationIndex?: number;
    routeSummary?: { lengthInMeters?: number; travelTimeInSeconds?: number };
    detailedError?: unknown;
  }>;
};

/** Flattened matrix cells keyed by destination index; failed cells stay null. */
export function parseMatrix(json: MatrixResponse, count: number): MatrixCell[] {
  const out: MatrixCell[] = Array.from({ length: count }, () => null);
  for (const cell of json.data ?? []) {
    const i = cell.destinationIndex;
    const s = cell.routeSummary;
    if (typeof i !== "number" || i < 0 || i >= count || !s) continue;
    if (typeof s.lengthInMeters !== "number" || typeof s.travelTimeInSeconds !== "number") continue;
    out[i] = { distanceM: s.lengthInMeters, durationS: s.travelTimeInSeconds };
  }
  return out;
}

export async function matrix(
  from: MatrixPoint,
  to: MatrixPoint[],
  timeoutMs = 4000,
): Promise<MatrixCell[] | null> {
  const key = process.env.TOMTOM_API_KEY;
  if (!key || to.length === 0) return null;

  const body = {
    origins: [{ point: { latitude: from.lat, longitude: from.lon } }],
    destinations: to.map((p) => ({ point: { latitude: p.lat, longitude: p.lon } })),
    options: { departAt: "now", traffic: "live", travelMode: "car", routeType: "fastest" },
  };

  try {
    const res = await fetch(`https://api.tomtom.com/routing/matrix/2?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return parseMatrix((await res.json()) as MatrixResponse, to.length);
  } catch {
    return null;
  }
}
