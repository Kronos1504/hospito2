import { NextResponse } from "next/server";

/** Server-side proxy for the TomTom Reachable Range API (15-minute drive area). */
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
    return NextResponse.json({ boundary: null }, { status: 400 });
  }

  const key = process.env.TOMTOM_API_KEY;
  if (!key) return NextResponse.json({ boundary: null });

  const budget = Math.round(Math.min(30, Math.max(5, minutes)) * 60);

  try {
    const res = await fetch(
      `https://api.tomtom.com/routing/1/calculateReachableRange/${lat},${lon}/json` +
        `?key=${key}&timeBudgetInSec=${budget}&travelMode=car&traffic=true`,
      { next: { revalidate: 60 } },
    );
    if (!res.ok) throw new Error(`TomTom ${res.status}`);
    const json = (await res.json()) as {
      reachableRange?: { boundary?: Array<{ latitude: number; longitude: number }> };
    };
    const ring = (json.reachableRange?.boundary ?? []).map(
      (p) => [p.longitude, p.latitude] as [number, number],
    );
    if (ring.length > 2) ring.push(ring[0]);
    return NextResponse.json({ boundary: ring.length > 2 ? ring : null, minutes: budget / 60 });
  } catch {
    return NextResponse.json({ boundary: null });
  }
}
