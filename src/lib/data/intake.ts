import "server-only";
import { api } from "@convex/_generated/api";
import { serverQuery } from "@/lib/convex/server";
import { getPublicConfig } from "@/lib/config";
import type { EmergencyCategory } from "@/lib/domain";

export type RequirementRow = {
  key: string;
  label: string;
  kind: "facility" | "bed" | "specialist" | "equipment";
  level: "essential" | "desirable";
  min: number;
  rationale: string | null;
  validationStatus: string;
};

/** Category template requirements, as editable starting points. */
export async function getRequirementTemplate(category: EmergencyCategory): Promise<RequirementRow[]> {
  return (await serverQuery(api.intake.requirementTemplate, {
    category,
  })) as RequirementRow[];
}

export async function getCapabilityCatalog() {
  return await serverQuery(api.intake.capabilityCatalog, {});
}

const TOMTOM_KEY = process.env.TOMTOM_API_KEY;

/** Address search. TomTom Geocoding + Places when configured, real OSM Nominatim as fallback. */
export async function searchAddress(query: string) {
  if (query.trim().length < 3) return [];
  if (TOMTOM_KEY) {
    const hits = await tomtomSearch(query);
    if (hits.length) return hits;
  }
  return nominatimGeocode(query);
}

type TomTomResult = {
  type?: string;
  address?: { freeformAddress?: string; streetName?: string };
  poi?: { name?: string };
  position?: { lat?: number; lon?: number };
};

/** Geocoding first; if it finds nothing, Places search for landmarks like "Hindmata Cinema". */
async function tomtomSearch(query: string) {
  const geocoded = await tomtomFetch("geocode", query);
  if (geocoded.length) return geocoded;
  return tomtomFetch("poiSearch", query);
}

async function tomtomFetch(kind: "geocode" | "poiSearch", query: string) {
  const url = new URL(`https://api.tomtom.com/search/2/${kind}/${encodeURIComponent(query)}.json`);
  url.searchParams.set("key", TOMTOM_KEY as string);
  url.searchParams.set("countrySet", "IN");
  url.searchParams.set("limit", "6");
  url.searchParams.set("lat", "19.076");
  url.searchParams.set("lon", "72.8777");
  url.searchParams.set("radius", "40000");

  try {
    const res = await fetch(url, { next: { revalidate: 300 } });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: TomTomResult[] };
    return (json.results ?? []).flatMap((r) => {
      const label = r.address?.freeformAddress;
      const lat = r.position?.lat;
      const lon = r.position?.lon;
      if (!label || typeof lat !== "number" || typeof lon !== "number") return [];
      return [
        {
          label,
          short: r.poi?.name ?? r.address?.streetName ?? label.split(",")[0],
          lat,
          lon,
          type: r.type ?? "address",
        },
      ];
    });
  } catch {
    return [];
  }
}

async function nominatimGeocode(query: string) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "6");
  const { city } = await getPublicConfig();
  url.searchParams.set("countrycodes", "in");
  url.searchParams.set(
    "viewbox",
    `${city.bboxWest},${city.bboxNorth},${city.bboxEast},${city.bboxSouth}`,
  );
  url.searchParams.set("bounded", "1");

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "GoldenHour-Mumbai/1.0 (emergency-response prototype)" },
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
      type: string;
      name?: string;
    }>;
    return json.map((r) => ({
      label: r.display_name,
      short: r.name ?? r.display_name.split(",")[0],
      lat: Number(r.lat),
      lon: Number(r.lon),
      type: r.type,
    }));
  } catch {
    return [];
  }
}

/** Ward lookup for a coordinate (real BMC boundaries). */
export async function wardForPoint(lat: number, lon: number) {
  return await serverQuery(api.intake.wardAtPoint, { lat, lon });
}

/** Nearby locality name for display. */
export async function localityForPoint(lat: number, lon: number) {
  const hit = await serverQuery(api.intake.localityAtPoint, { lat, lon });
  return hit?.name ?? null;
}
