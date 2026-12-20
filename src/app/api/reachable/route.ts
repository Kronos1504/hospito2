import { NextResponse } from "next/server";
import { parseValhallaIsochrone, valhallaGet } from "@/lib/valhalla";

/**
 * Drive-time reachable area: TomTom Reachable Range (live traffic) when
 * configured, otherwise the keyless Valhalla isochrone (road network, not
 * traffic-aware). `source` tells the UI which one was used.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  const minutes = Number(url.searchParams.get("minutes") ?? 15);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    !Number.isFinite(minutes) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return NextResponse.json({ boundary: null, source: null }, { status: 400 });
  }

  const budget = Math.round(Math.min(30, Math.max(5, minutes)) * 60);
  const key = process.env.TOMTOM_API_KEY;
  if (key) {
    try {
      const res = await fetch(
        `https://api.tomtom.com/routing/1/calculateReachableRange/${lat},${lon}/json` +
          `?key=${key}&timeBudgetInSec=${budget}&travelMode=car&traffic=true`,
        { next: { revalidate: 60 }, signal: AbortSignal.timeout(5000) },
      );
      if (!res.ok) throw new Error(`TomTom ${res.status}`);
      const json = (await res.json()) as {
        reachableRange?: { boundary?: Array<{ latitude: number; longitude: number }> };
      };
      const ring = (json.reachableRange?.boundary ?? []).map(
        (p) => [p.longitude, p.latitude] as [number, number],
      );
      if (ring.length > 2) ring.push(ring[0]);
      if (ring.length > 2) {
        return NextResponse.json({ boundary: ring, minutes: budget / 60, source: "tomtom" });
      }
    } catch {
      // Fall through to the keyless Valhalla isochrone.
    }
  }

  const json = await valhallaGet<{ features?: Array<{ geometry?: { coordinates?: unknown } }> }>(
    "isochrone",
    {
      locations: [{ lat, lon }],
      costing: "auto",
      contours: [{ time: budget / 60 }],
      polygons: true,
    },
    { timeoutMs: 5000, revalidate: 60 },
  );
  const boundary = parseValhallaIsochrone(json);
  return NextResponse.json({
    boundary,
    minutes: budget / 60,
    source: boundary ? "valhalla" : null,
  });
}
