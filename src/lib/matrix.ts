import "server-only";
import { valhallaGet } from "@/lib/valhalla";

/**
 * Travel-time matrices, tried in order until one returns cells:
 *   1. TomTom Matrix Routing v2 (live traffic) when TOMTOM_API_KEY is set
 *   2. Mapbox Matrix API, driving-traffic profile, when MAPBOX_ACCESS_TOKEN is set
 *   3. OSRM public `/table` (keyless, road network, not traffic-aware)
 *   4. Valhalla public `/sources_to_targets` (keyless, road network, not traffic-aware)
 */

export type MatrixPoint = { lat: number; lon: number };
export type MatrixCell = { distanceM: number; durationS: number } | null;
export type MatrixProvider = "tomtom_matrix" | "mapbox_matrix" | "osrm_table" | "valhalla_matrix";
export type MatrixResult = {
  provider: MatrixProvider;
  trafficAware: boolean;
  /** cells[originIndex][destinationIndex] */
  cells: MatrixCell[][];
};

const osrmBase = () => process.env.OSRM_BASE_URL ?? "https://router.project-osrm.org";

function emptyGrid(rows: number, cols: number): MatrixCell[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => null));
}

function hasAny(cells: MatrixCell[][]): boolean {
  return cells.some((row) => row.some((cell) => cell !== null));
}

type TomTomMatrixResponse = {
  data?: Array<{
    originIndex?: number;
    destinationIndex?: number;
    routeSummary?: { lengthInMeters?: number; travelTimeInSeconds?: number };
    detailedError?: unknown;
  }>;
};

/** Flattened single-origin TomTom matrix cells keyed by destination index; failures stay null. */
export function parseMatrix(json: TomTomMatrixResponse, count: number): MatrixCell[] {
  return parseTomTomMatrix(json, 1, count)[0];
}

/** TomTom Matrix v2 cells indexed by originIndex and destinationIndex. */
export function parseTomTomMatrix(
  json: TomTomMatrixResponse,
  origins: number,
  destinations: number,
): MatrixCell[][] {
  const out = emptyGrid(origins, destinations);
  for (const cell of json.data ?? []) {
    const i = cell.originIndex ?? 0;
    const j = cell.destinationIndex;
    const s = cell.routeSummary;
    if (
      typeof i !== "number" || i < 0 || i >= origins ||
      typeof j !== "number" || j < 0 || j >= destinations || !s
    ) continue;
    if (typeof s.lengthInMeters !== "number" || typeof s.travelTimeInSeconds !== "number") continue;
    out[i][j] = { distanceM: s.lengthInMeters, durationS: s.travelTimeInSeconds };
  }
  return out;
}

type MapboxMatrixResponse = {
  code?: string;
  durations?: Array<Array<number | null>>;
  distances?: Array<Array<number | null>>;
};

/** Mapbox Matrix rows are sources, columns are destinations; meters and seconds. */
export function parseMapboxMatrix(
  json: MapboxMatrixResponse,
  origins: number,
  destinations: number,
): MatrixCell[][] {
  const out = emptyGrid(origins, destinations);
  for (let i = 0; i < origins; i++) {
    for (let j = 0; j < destinations; j++) {
      const durationS = json.durations?.[i]?.[j];
      const distanceM = json.distances?.[i]?.[j];
      if (typeof durationS === "number" && typeof distanceM === "number") {
        out[i][j] = { distanceM, durationS };
      }
    }
  }
  return out;
}

type TableJson = {
  code?: string;
  durations?: Array<Array<number | null>>;
  distances?: Array<Array<number | null>>;
};

/** OSRM `/table` rows are sources, columns are destinations; meters and seconds. */
export function parseOsrmTable(
  json: TableJson | null,
  origins: number,
  destinations: number,
): MatrixCell[][] | null {
  if (!json || json.code !== "Ok") return null;
  const out = emptyGrid(origins, destinations);
  for (let i = 0; i < origins; i++) {
    for (let j = 0; j < destinations; j++) {
      const durationS = json.durations?.[i]?.[j];
      const distanceM = json.distances?.[i]?.[j];
      if (typeof durationS === "number" && typeof distanceM === "number") {
        out[i][j] = { distanceM, durationS };
      }
    }
  }
  return hasAny(out) ? out : null;
}

type ValhallaMatrixResponse = {
  sources_to_targets?: Array<Array<{ time?: number | null; distance?: number | null } | null>>;
};

/** Valhalla returns time in seconds and distance in kilometres. */
export function parseValhallaMatrix(
  json: ValhallaMatrixResponse | null,
  origins: number,
  destinations: number,
): MatrixCell[][] | null {
  if (!json?.sources_to_targets) return null;
  const out = emptyGrid(origins, destinations);
  for (let i = 0; i < origins; i++) {
    for (let j = 0; j < destinations; j++) {
      const cell = json.sources_to_targets[i]?.[j];
      if (cell && typeof cell.time === "number" && typeof cell.distance === "number") {
        out[i][j] = { distanceM: cell.distance * 1000, durationS: cell.time };
      }
    }
  }
  return hasAny(out) ? out : null;
}

async function matrixTomTom(
  origins: MatrixPoint[],
  destinations: MatrixPoint[],
  timeoutMs: number,
): Promise<MatrixResult | null> {
  const key = process.env.TOMTOM_API_KEY;
  if (!key) return null;

  const body = {
    origins: origins.map((p) => ({ point: { latitude: p.lat, longitude: p.lon } })),
    destinations: destinations.map((p) => ({ point: { latitude: p.lat, longitude: p.lon } })),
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
    const cells = parseTomTomMatrix(
      (await res.json()) as TomTomMatrixResponse,
      origins.length,
      destinations.length,
    );
    return hasAny(cells) ? { provider: "tomtom_matrix", trafficAware: true, cells } : null;
  } catch {
    return null;
  }
}

type MapboxDirectionsLite = {
  code?: string;
  routes?: Array<{ distance?: number; duration?: number }>;
};

/** Mapbox Matrix rejects single-element (1×1) requests; use Directions for those. */
async function mapboxSingle(
  from: MatrixPoint,
  to: MatrixPoint,
  token: string,
  timeoutMs: number,
): Promise<MatrixCell> {
  const url = new URL(
    `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${from.lon},${from.lat};${to.lon},${to.lat}`,
  );
  url.searchParams.set("alternatives", "false");
  url.searchParams.set("overview", "false");
  url.searchParams.set("access_token", token);
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    const json = (await res.json()) as MapboxDirectionsLite;
    const route = json.routes?.[0];
    if (json.code !== "Ok" || typeof route?.distance !== "number" || typeof route?.duration !== "number") {
      return null;
    }
    return { distanceM: Math.round(route.distance), durationS: route.duration };
  } catch {
    return null;
  }
}

async function mapboxMatrixRequest(
  origins: MatrixPoint[],
  destinations: MatrixPoint[],
  token: string,
  timeoutMs: number,
): Promise<MatrixCell[][] | null> {
  const coords = [...origins, ...destinations].map((p) => `${p.lon},${p.lat}`).join(";");
  const sources = origins.map((_, i) => i).join(";");
  const dests = destinations.map((_, j) => origins.length + j).join(";");
  const url = new URL(`https://api.mapbox.com/directions-matrix/v1/mapbox/driving-traffic/${coords}`);
  url.searchParams.set("sources", sources);
  url.searchParams.set("destinations", dests);
  url.searchParams.set("annotations", "duration,distance");
  url.searchParams.set("access_token", token);
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    const cells = parseMapboxMatrix(
      (await res.json()) as MapboxMatrixResponse,
      origins.length,
      destinations.length,
    );
    return hasAny(cells) ? cells : null;
  } catch {
    return null;
  }
}

function chunkRanges(length: number, size: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let start = 0; start < length; start += size) out.push([start, Math.min(length, start + size)]);
  return out;
}

async function matrixMapbox(
  origins: MatrixPoint[],
  destinations: MatrixPoint[],
  timeoutMs: number,
): Promise<MatrixResult | null> {
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) return null;

  // driving-traffic accepts at most 10 coordinates per request.
  const oSize = origins.length === 1 ? 1 : destinations.length === 1 ? 9 : 5;
  const dSize = origins.length === 1 ? 9 : destinations.length === 1 ? 1 : 5;
  const out = emptyGrid(origins.length, destinations.length);
  let requests = 0;

  for (const [os, oe] of chunkRanges(origins.length, oSize)) {
    for (const [ds, de] of chunkRanges(destinations.length, dSize)) {
      if (++requests > 6) break;
      const oChunk = origins.slice(os, oe);
      const dChunk = destinations.slice(ds, de);
      if (oChunk.length === 1 && dChunk.length === 1) {
        const cell = await mapboxSingle(oChunk[0], dChunk[0], token, timeoutMs);
        if (cell) out[os][ds] = cell;
        continue;
      }
      const cells = await mapboxMatrixRequest(oChunk, dChunk, token, timeoutMs);
      if (!cells) continue;
      cells.forEach((row, i) =>
        row.forEach((cell, j) => {
          out[os + i][ds + j] = cell;
        }),
      );
    }
  }

  return hasAny(out) ? { provider: "mapbox_matrix", trafficAware: true, cells: out } : null;
}

async function matrixOsrm(
  origins: MatrixPoint[],
  destinations: MatrixPoint[],
  timeoutMs: number,
): Promise<MatrixResult | null> {
  const points = [...origins, ...destinations];
  if (points.length > 100) return null; // public demo limit
  const coords = points.map((p) => `${p.lon},${p.lat}`).join(";");
  const sources = origins.map((_, i) => i).join(";");
  const dests = destinations.map((_, j) => origins.length + j).join(";");
  const url =
    `${osrmBase()}/table/v1/driving/${coords}` +
    `?sources=${sources}&destinations=${dests}&annotations=duration,distance`;

  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "User-Agent": "GoldenHour-Mumbai/1.0 (emergency-response prototype)" },
    });
    if (!res.ok) return null;
    const cells = parseOsrmTable(
      (await res.json()) as TableJson,
      origins.length,
      destinations.length,
    );
    return cells ? { provider: "osrm_table", trafficAware: false, cells } : null;
  } catch {
    return null;
  }
}

async function matrixValhalla(
  origins: MatrixPoint[],
  destinations: MatrixPoint[],
  timeoutMs: number,
): Promise<MatrixResult | null> {
  const json = await valhallaGet<ValhallaMatrixResponse>(
    "sources_to_targets",
    {
      sources: origins.map((p) => ({ lat: p.lat, lon: p.lon })),
      targets: destinations.map((p) => ({ lat: p.lat, lon: p.lon })),
      costing: "auto",
    },
    { timeoutMs },
  );
  const cells = parseValhallaMatrix(json, origins.length, destinations.length);
  return cells ? { provider: "valhalla_matrix", trafficAware: false, cells } : null;
}

export async function matrix(
  origins: MatrixPoint[],
  destinations: MatrixPoint[],
  timeoutMs = 4000,
): Promise<MatrixResult | null> {
  if (!origins.length || !destinations.length) return null;

  if (process.env.TOMTOM_API_KEY) {
    const result = await matrixTomTom(origins, destinations, timeoutMs);
    if (result) return result;
  }
  if (process.env.MAPBOX_ACCESS_TOKEN) {
    const result = await matrixMapbox(origins, destinations, timeoutMs);
    if (result) return result;
  }
  const osrm = await matrixOsrm(origins, destinations, timeoutMs);
  if (osrm) return osrm;
  return matrixValhalla(origins, destinations, timeoutMs);
}
