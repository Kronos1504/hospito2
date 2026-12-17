import "server-only";

/**
 * Routing provider abstraction.
 *
 * OSRM (public demo server) gives real road-network routes but is not
 * traffic-aware. When TOMTOM_API_KEY is set, TomTom supplies traffic-aware
 * ETAs instead; OSRM remains the fallback if TomTom fails.
 */

export type RouteAlternative = {
  distanceM: number;
  durationS: number;
  geometry: [number, number][]; // [lon, lat]
  summary: string;
  weight: number;
};

export type RouteResult = {
  provider: string;
  profile: string;
  trafficAware: boolean;
  alternatives: RouteAlternative[];
  fetchedAt: string;
  degraded: boolean;
  error?: string;
};

export type TomTomRoute = {
  summary?: { lengthInMeters?: number; travelTimeInSeconds?: number };
  legs?: Array<{ points?: Array<{ latitude: number; longitude: number }> }>;
};

const OSRM_BASE = process.env.OSRM_BASE_URL ?? "https://router.project-osrm.org";
const TOMTOM_KEY = process.env.TOMTOM_API_KEY;

/** TomTom returns lat/lon points; the app's geometry is [lon, lat]. */
export function tomtomAlternatives(routes: TomTomRoute[] | undefined): RouteAlternative[] {
  return (routes ?? []).flatMap((r) => {
    const points = (r.legs ?? []).flatMap((l) => l.points ?? []);
    if (!points.length || r.summary?.lengthInMeters == null) return [];
    return [
      {
        distanceM: Math.round(r.summary.lengthInMeters),
        durationS: Math.round(r.summary.travelTimeInSeconds ?? 0),
        geometry: points.map((p) => [p.longitude, p.latitude] as [number, number]),
        summary: "traffic-aware",
        weight: r.summary.travelTimeInSeconds ?? 0,
      },
    ];
  });
}

async function routeTomTom(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  alternatives: number,
  timeoutMs: number,
): Promise<RouteResult> {
  const alt = Math.min(Math.max(alternatives - 1, 0), 5);
  const locs = `${from.lat},${from.lon}:${to.lat},${to.lon}`;
  const url =
    `https://api.tomtom.com/routing/1/calculateRoute/${locs}/json` +
    `?key=${TOMTOM_KEY}&traffic=true&travelMode=car&routeType=fastest&maxAlternatives=${alt}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`TomTom ${res.status}`);
    const json = (await res.json()) as { routes?: TomTomRoute[] };
    const routes = tomtomAlternatives(json.routes);
    if (!routes.length) throw new Error("TomTom returned no route");
    return {
      provider: "tomtom",
      profile: "driving",
      trafficAware: true,
      degraded: false,
      fetchedAt: new Date().toISOString(),
      alternatives: routes,
    };
  } catch (err) {
    return {
      provider: "tomtom",
      profile: "driving",
      trafficAware: true,
      degraded: true,
      fetchedAt: new Date().toISOString(),
      alternatives: [],
      error: err instanceof Error ? err.message : "routing unavailable",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function routeOsrm(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  alternatives: number,
  timeoutMs: number,
): Promise<RouteResult> {
  const url =
    `${OSRM_BASE}/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}` +
    `?overview=full&geometries=geojson&alternatives=${alternatives}&steps=false`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "GoldenHour-Mumbai/1.0 (emergency-response prototype)" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const json = (await res.json()) as {
      code: string;
      routes?: Array<{
        distance: number;
        duration: number;
        weight: number;
        weight_name: string;
        geometry: { coordinates: [number, number][] };
      }>;
    };
    if (json.code !== "Ok" || !json.routes?.length) {
      throw new Error(`OSRM code ${json.code}`);
    }
    return {
      provider: "osrm_public",
      profile: "driving",
      trafficAware: false,
      degraded: false,
      fetchedAt: new Date().toISOString(),
      alternatives: json.routes.map((r) => ({
        distanceM: Math.round(r.distance),
        durationS: Math.round(r.duration),
        geometry: r.geometry.coordinates,
        summary: r.weight_name ?? "fastest",
        weight: r.weight,
      })),
    };
  } catch (err) {
    return {
      provider: "osrm_public",
      profile: "driving",
      trafficAware: false,
      degraded: true,
      fetchedAt: new Date().toISOString(),
      alternatives: [],
      error: err instanceof Error ? err.message : "routing unavailable",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function route(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  opts: { alternatives?: number; timeoutMs?: number } = {},
): Promise<RouteResult> {
  const alternatives = opts.alternatives ?? 3;
  const timeoutMs = opts.timeoutMs ?? 6000;

  if (TOMTOM_KEY) {
    const live = await routeTomTom(from, to, alternatives, timeoutMs);
    if (!live.degraded) return live;
  }
  return routeOsrm(from, to, alternatives, timeoutMs);
}

export { haversineKm, estimateMinutes } from "@/lib/geo";
