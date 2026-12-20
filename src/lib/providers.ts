import "server-only";

/**
 * Free live-traffic providers, both with free tiers and server-side keys:
 * TomTom (first choice, also powers incidents/flow/reachable range/search)
 * and Mapbox (driving-traffic routing + matrix). Without either key the app
 * falls back to keyless road-network routing (OSRM, Valhalla).
 */
export type LiveTrafficProvider = "tomtom" | "mapbox";

export function liveTrafficProvider(): LiveTrafficProvider | null {
  if (process.env.TOMTOM_API_KEY) return "tomtom";
  if (process.env.MAPBOX_ACCESS_TOKEN) return "mapbox";
  return null;
}

export function hasLiveTraffic(): boolean {
  return liveTrafficProvider() !== null;
}
