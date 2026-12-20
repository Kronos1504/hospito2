import "server-only";
import { valhallaGet } from "@/lib/valhalla";

/**
 * Routing provider abstraction.
 *
 * Tried in order until one returns a route:
 *   1. TomTom Routing API (traffic-aware) when TOMTOM_API_KEY is set
 *   2. Mapbox Directions API, driving-traffic profile, when MAPBOX_ACCESS_TOKEN is set
 *   3. OSRM public demo server (keyless, road network, not traffic-aware)
 *   4. Valhalla public server (keyless, road network, not traffic-aware)
 *
 * Both keyed providers have free tiers; keys stay server-side.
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

export type MapboxRoute = {
  distance?: number;
  duration?: number;
  geometry?: { coordinates?: [number, number][] };
};

const osrmBase = () => process.env.OSRM_BASE_URL ?? "https://router.project-osrm.org";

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

/** Mapbox Directions (geojson) routes → RouteAlternative[]. */
export function mapboxAlternatives(routes: MapboxRoute[] | undefined): RouteAlternative[] {
  return (routes ?? []).flatMap((r) => {
    const geometry = r.geometry?.coordinates;
    if (!geometry?.length || typeof r.distance !== "number" || typeof r.duration !== "number") return [];
    return [
      {
        distanceM: Math.round(r.distance),
        durationS: Math.round(r.duration),
        geometry,
        summary: "traffic-aware",
        weight: r.duration,
      },
    ];
  });
}

/** Decode a Google/Valhalla encoded polyline. Valhalla uses precision 6. */
export function decodePolyline(str: string, precision = 6): [number, number][] {
  let index = 0;
  let lat = 0;
  let lng = 0;
  const factor = 10 ** precision;
  const out: [number, number][] = [];
  const nextDelta = () => {
    let shift = 0;
    let result = 0;
    let byte = 0;
    do {
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (index < str.length) {
    lat += nextDelta();
    lng += nextDelta();
    out.push([lng / factor, lat / factor]);
  }
  return out;
}

type ValhallaTrip = {
  trip?: { summary?: { time?: number; length?: number }; legs?: Array<{ shape?: string }> };
};

/** Valhalla `/route` response → RouteAlternative[] (one unpacked route). */
export function valhallaAlternative(json: ValhallaTrip | null | undefined): RouteAlternative[] {
  const trip = json?.trip;
  const time = trip?.summary?.time;
  const lengthKm = trip?.summary?.length;
  const shape = (trip?.legs ?? []).map((l) => l.shape ?? "").join("");
  if (typeof time !== "number" || typeof lengthKm !== "number" || !shape) return [];
  const geometry = decodePolyline(shape, 6);
  if (geometry.length < 2) return [];
  return [
    {
      distanceM: Math.round(lengthKm * 1000),
      durationS: Math.round(time),
      geometry,
      summary: "road network",
      weight: time,
    },
  ];
}

function degraded(provider: string, trafficAware: boolean, err: unknown): RouteResult {
  return {
    provider,
    profile: "driving",
    trafficAware,
    degraded: true,
    fetchedAt: new Date().toISOString(),
    alternatives: [],
    error: err instanceof Error ? err.message : "routing unavailable",
  };
}

async function routeTomTom(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  alternatives: number,
  timeoutMs: number,
): Promise<RouteResult> {
  const key = process.env.TOMTOM_API_KEY;
  if (!key) return degraded("tomtom", true, new Error("TomTom not configured"));
  const alt = Math.min(Math.max(alternatives - 1, 0), 5);
  const locs = `${from.lat},${from.lon}:${to.lat},${to.lon}`;
  const url =
    `https://api.tomtom.com/routing/1/calculateRoute/${locs}/json` +
    `?key=${key}&traffic=true&travelMode=car&routeType=fastest&maxAlternatives=${alt}`;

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
    return degraded("tomtom", true, err);
  } finally {
    clearTimeout(timer);
  }
}

async function routeMapbox(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  alternatives: number,
  timeoutMs: number,
): Promise<RouteResult> {
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) return degraded("mapbox", true, new Error("Mapbox not configured"));
  const url = new URL(
    `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${from.lon},${from.lat};${to.lon},${to.lat}`,
  );
  url.searchParams.set("alternatives", alternatives > 1 ? "true" : "false");
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("overview", "full");
  url.searchParams.set("access_token", token);

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Mapbox ${res.status}`);
    const json = (await res.json()) as { code?: string; routes?: MapboxRoute[] };
    if (json.code !== "Ok") throw new Error(`Mapbox code ${json.code ?? "unknown"}`);
    const routes = mapboxAlternatives(json.routes);
    if (!routes.length) throw new Error("Mapbox returned no route");
    return {
      provider: "mapbox",
      profile: "driving",
      trafficAware: true,
      degraded: false,
      fetchedAt: new Date().toISOString(),
      alternatives: routes,
    };
  } catch (err) {
    return degraded("mapbox", true, err);
  }
}

async function routeOsrm(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  alternatives: number,
  timeoutMs: number,
): Promise<RouteResult> {
  const url =
    `${osrmBase()}/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}` +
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
    return degraded("osrm_public", false, err);
  } finally {
    clearTimeout(timer);
  }
}

async function routeValhalla(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  timeoutMs: number,
): Promise<RouteResult> {
  const json = await valhallaGet<ValhallaTrip>(
    "route",
    {
      locations: [
        { lat: from.lat, lon: from.lon },
        { lat: to.lat, lon: to.lon },
      ],
      costing: "auto",
      directions_options: { units: "kilometers" },
    },
    { timeoutMs },
  );
  const routes = valhallaAlternative(json);
  if (!routes.length) return degraded("valhalla_public", false, new Error("Valhalla returned no route"));
  return {
    provider: "valhalla_public",
    profile: "driving",
    trafficAware: false,
    degraded: false,
    fetchedAt: new Date().toISOString(),
    alternatives: routes,
  };
}

export async function route(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  opts: { alternatives?: number; timeoutMs?: number } = {},
): Promise<RouteResult> {
  const alternatives = opts.alternatives ?? 3;
  const timeoutMs = opts.timeoutMs ?? 6000;

  const attempts: Array<() => Promise<RouteResult>> = [
    () => routeOsrm(from, to, alternatives, timeoutMs),
    () => routeValhalla(from, to, timeoutMs),
  ];
  if (process.env.MAPBOX_ACCESS_TOKEN) {
    attempts.unshift(() => routeMapbox(from, to, alternatives, timeoutMs));
  }
  if (process.env.TOMTOM_API_KEY) {
    attempts.unshift(() => routeTomTom(from, to, alternatives, timeoutMs));
  }

  let last: RouteResult | null = null;
  for (const attempt of attempts) {
    const result = await attempt();
    if (!result.degraded) return result;
    last = result;
  }
  return last ?? routeOsrm(from, to, alternatives, timeoutMs);
}

export { haversineKm, estimateMinutes } from "@/lib/geo";
