// Fetches real OpenStreetMap hospitals for the Thane and Navi Mumbai belt.
// Output: convex/seed/expansion.json (used by convex/seed.ts extras mutation).
import { writeFileSync } from "node:fs";

const AREAS = [
  { city: "Thane", bbox: [19.14, 72.92, 19.28, 73.06] },
  { city: "Navi Mumbai", bbox: [18.93, 72.97, 19.13, 73.15] },
];
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const TYPE_MAP = {
  government: "state_government",
  municipal: "municipal",
  district: "state_government",
  private: "private",
  trust: "trust",
};

function overpassQuery(bbox) {
  const [s, w, n, e] = bbox;
  const box = `${s},${w},${n},${e}`;
  return `[out:json][timeout:40];
(
  nwr["amenity"="hospital"](${box});
);
out center tags;`;
}

async function fetchArea(area) {
  const body = new URLSearchParams({ data: overpassQuery(area.bbox) });
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Hospito/1.0 (emergency routing prototype)" },
        body,
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const rows = [];
      for (const el of json.elements ?? []) {
        const tags = el.tags ?? {};
        const name = (tags.name ?? tags["name:en"] ?? "").trim();
        if (!name) continue;
        const lat = typeof el.lat === "number" ? el.lat : el.center?.lat;
        const lon = typeof el.lon === "number" ? el.lon : el.center?.lon;
        if (typeof lat !== "number" || typeof lon !== "number") continue;
        const street = [tags["addr:housenumber"], tags["addr:street"], tags["addr:suburb"]]
          .filter(Boolean)
          .join(", ");
        rows.push({
          name,
          shortName: name.length > 34 ? name.slice(0, 32).trim() + "…" : name,
          address: [street, area.city, "Maharashtra"].filter(Boolean).join(", "),
          lat: Math.round(lat * 1e6) / 1e6,
          lon: Math.round(lon * 1e6) / 1e6,
          hospitalType: TYPE_MAP[tags.healthcare] ?? "private",
          sourceRef: `https://www.openstreetmap.org/${el.type}/${el.id}`,
          city: area.city,
        });
      }
      return rows;
    } catch {
      // try next endpoint
    }
  }
  throw new Error(`Overpass failed for ${area.city}`);
}

const seen = new Set();
const hospitals = [];
for (const area of AREAS) {
  const rows = await fetchArea(area);
  // Keep the naming-clear, larger list; de-duplicate by name + rounded point.
  const sorted = rows.sort((a, b) => a.name.localeCompare(b.name));
  let kept = 0;
  for (const r of sorted) {
    const key = `${r.name.toLowerCase()}|${r.lat.toFixed(3)}|${r.lon.toFixed(3)}`;
    if (seen.has(key)) continue;
    // Skip small clinics that OSM still tags as hospitals when the name says clinic.
    if (/clinic|polyclinic|diagnostic|dental|eye care|ivf/i.test(r.name)) continue;
    seen.add(key);
    hospitals.push(r);
    kept++;
    if (kept >= 22) break;
  }
  console.log(`${area.city}: fetched ${rows.length}, kept ${kept}`);
}

const out = { retrievedAt: new Date().toISOString(), source: "OpenStreetMap via Overpass API (ODbL 1.0)", hospitals };
writeFileSync(new URL("../convex/seed/expansion.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote ${hospitals.length} hospitals to convex/seed/expansion.json`);
