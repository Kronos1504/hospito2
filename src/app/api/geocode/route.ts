import { NextResponse } from "next/server";
import { searchAddress } from "@/lib/data/intake";

/** Server-side Nominatim proxy: keeps the identifying User-Agent and rate limit in one place. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  if (q.trim().length < 3) return NextResponse.json({ results: [] });
  const results = await searchAddress(q);
  return NextResponse.json({ results }, { headers: { "Cache-Control": "public, max-age=300" } });
}
