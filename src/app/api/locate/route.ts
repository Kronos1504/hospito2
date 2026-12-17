import { NextResponse } from "next/server";
import { api } from "@convex/_generated/api";
import { publicQuery } from "@/lib/convex/server";

/** Resolves the BMC ward and nearest locality for a coordinate. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return NextResponse.json({ ward: null, locality: null, address: null }, { status: 400 });
  }

  const [ward, locality] = await Promise.all([
    publicQuery(api.intake.wardAtPoint, { lat, lon }),
    publicQuery(api.intake.localityAtPoint, { lat, lon }),
  ]);

  return NextResponse.json({
    ward,
    locality: locality?.name ?? null,
    address: await reverseGeocode(lat, lon),
  });
}

/** TomTom reverse geocoding for a human-readable address; null when unconfigured. */
async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  const key = process.env.TOMTOM_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`https://api.tomtom.com/search/2/reverseGeocode/${lat},${lon}.json?key=${key}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      addresses?: Array<{ address?: { freeformAddress?: string } }>;
    };
    return json.addresses?.[0]?.address?.freeformAddress ?? null;
  } catch {
    return null;
  }
}
