import "server-only";
import { getPublicConfig } from "@/lib/config";
import type { HazardCircle } from "@/lib/route-hazards";

/**
 * Real road incidents from the TomTom Traffic API (Mumbai bounding box).
 * These are live, external facts: they are merged into the hazard workspace
 * but never written to the database, so no external row is ever mutated.
 */

export type TomTomIncidentFeature = {
  geometry?: { type?: string; coordinates?: unknown };
  properties?: {
    id?: string;
    iconCategory?: number;
    magnitudeOfDelay?: number;
    startTime?: string;
    endTime?: string;
    from?: string;
    to?: string;
    length?: number;
    delay?: number;
    roadNumbers?: string[];
    events?: Array<{ description?: string }>;
  };
};

export type LiveHazard = {
  id: string;
  type: string;
  severity: string;
  title: string;
  description: string | null;
  lat: number | null;
  lon: number | null;
  radius: number;
  status: "active";
  source: "tomtom";
  reportedBy: string;
  reportedAt: string;
  corridor: null;
  ward: null;
};

const CATEGORY: Record<number, string> = {
  1: "accident",
  2: "other", // fog
  3: "other", // dangerous conditions
  4: "waterlogging", // rain
  5: "other", // ice
  6: "congestion", // jam
  7: "road_closure", // lane closed
  8: "road_closure", // road closed
  9: "construction", // road works
  10: "other", // wind
  11: "flooding",
  12: "other", // detour
};

export function tomtomIncidentsToHazards(features: TomTomIncidentFeature[] | undefined): LiveHazard[] {
  return (features ?? []).flatMap((f, i) => {
    const p = f.properties ?? {};
    const point = firstPoint(f.geometry?.coordinates);
    if (!point) return [];
    const category = CATEGORY[p.iconCategory ?? -1] ?? "other";
    const magnitude = p.magnitudeOfDelay ?? 0;
    const from = p.from?.trim();
    const to = p.to?.trim();
    const delayMin = Math.round((p.delay ?? 0) / 60);
    const details = [from && to ? `${from} → ${to}` : from ?? to, delayMin >= 1 ? `${delayMin} min delay` : null]
      .filter(Boolean)
      .join(" · ");

    return [
      {
        id: `tomtom-${p.id ?? i}`,
        type: category,
        severity: magnitude === 1 ? "low" : magnitude >= 3 ? "high" : "moderate",
        title: p.events?.[0]?.description ?? (from && to ? `${from} – ${to}` : "TomTom traffic incident"),
        description: details || null,
        lat: point[1],
        lon: point[0],
        radius: Math.min(1000, Math.max(150, Math.round((p.length ?? 0) / 2))),
        status: "active",
        source: "tomtom",
        reportedBy: "TomTom Traffic",
        reportedAt: p.startTime ?? new Date().toISOString(),
        corridor: null,
        ward: null,
      },
    ];
  });
}

function firstPoint(coords: unknown): [number, number] | null {
  if (!Array.isArray(coords) || coords.length < 2) return null;
  if (typeof coords[0] === "number" && typeof coords[1] === "number") {
    return [coords[0], coords[1]];
  }
  const first = coords[0];
  if (Array.isArray(first) && typeof first[0] === "number" && typeof first[1] === "number") {
    return [first[0], first[1]];
  }
  return null;
}

const FIELDS =
  "{incidents{type,geometry{type,coordinates},properties{id,iconCategory,magnitudeOfDelay,startTime,endTime,from,to,length,delay,roadNumbers,events{description}}}}";

export type LiveIncidentFeed = {
  incidents: LiveHazard[]; total: number;
  state: "available" | "not_configured" | "unavailable";
  closures: HazardCircle[];
};

/** Approximate reported road-closure lines with small overlapping circles.
 * These are prototype buffers around provider geometry, not flood predictions.
 */
export function incidentClosureHazards(features: TomTomIncidentFeature[]): HazardCircle[] {
  return features.flatMap((f, index) => {
    if (f.properties?.iconCategory !== 8) return [];
    const coords = f.geometry?.coordinates;
    if (!Array.isArray(coords)) return [];
    const points: [number, number][] = typeof coords[0] === "number"
      ? [coords as [number, number]]
      : coords.filter((p): p is [number, number] =>
          Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (!points.length || !points.every(p => Number.isFinite(p[0]) && Number.isFinite(p[1]))) return [];
    const id = f.properties?.id ?? String(index);
    const title = f.properties?.events?.[0]?.description ?? "Reported road closure";
    const circles: HazardCircle[] = [];
    const add = (lon: number, lat: number, radius: number) => circles.push({
      id: `tomtom-${id}-${circles.length}`, title, severity: "impassable",
      lat, lon, affected_radius_m: radius,
    });
    if (points.length === 1) add(points[0][0], points[0][1], 150);
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i];
      const meters = Math.hypot((bx - ax) * 111320 * Math.cos(ay * Math.PI / 180), (by - ay) * 110570);
      const steps = Math.max(1, Math.min(100, Math.ceil(meters / 100)));
      for (let j = 0; j < steps; j++) {
        const t = (j + 0.5) / steps;
        add(ax + (bx - ax) * t, ay + (by - ay) * t, Math.max(75, meters / steps / 2 + 25));
      }
    }
    return circles;
  });
}

/** Present incidents in the Mumbai bbox plus the full count. Empty on failure. */
export async function getLiveIncidentFeed(): Promise<LiveIncidentFeed> {
  const key = process.env.TOMTOM_API_KEY;
  if (!key) return { incidents: [], total: 0, state: "not_configured", closures: [] };

  const { city } = await getPublicConfig();
  const url = new URL("https://api.tomtom.com/traffic/services/5/incidentDetails");
  url.searchParams.set("key", key);
  url.searchParams.set(
    "bbox",
    `${city.bboxWest},${city.bboxSouth},${city.bboxEast},${city.bboxNorth}`,
  );
  url.searchParams.set("fields", FIELDS);
  url.searchParams.set("language", "en-GB");
  url.searchParams.set("timeValidityFilter", "present");

  try {
    const res = await fetch(url, { next: { revalidate: 60 }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return { incidents: [], total: 0, state: "unavailable", closures: [] };
    const json = (await res.json()) as { incidents?: TomTomIncidentFeature[] };
    // Mumbai typically has 500+ live incidents; keep the worst 120 so the map
    // and dispatcher list stay usable, but report the true total.
    const all = json.incidents ?? [];
    const worst = [...all]
      .sort(
        (a, b) =>
          (b.properties?.magnitudeOfDelay ?? 0) - (a.properties?.magnitudeOfDelay ?? 0) ||
          (b.properties?.delay ?? 0) - (a.properties?.delay ?? 0),
      )
      .slice(0, 120);
    return { incidents: tomtomIncidentsToHazards(worst), total: all.length, state: "available", closures: incidentClosureHazards(all) };
  } catch {
    return { incidents: [], total: 0, state: "unavailable", closures: [] };
  }
}

/** The 120 worst present incidents, for the dispatcher hazard workspace. */
export async function getLiveIncidents(): Promise<LiveHazard[]> {
  return (await getLiveIncidentFeed()).incidents;
}
