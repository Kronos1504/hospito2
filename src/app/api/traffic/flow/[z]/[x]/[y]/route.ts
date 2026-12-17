import { NextResponse } from "next/server";

/**
 * Server-side proxy for TomTom traffic-flow raster tiles, so the API key never
 * reaches the browser. Without a key it returns a transparent tile and the map
 * renders normally.
 */

const EMPTY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

function png(body: BodyInit, cache: string) {
  return new NextResponse(body, {
    headers: { "Content-Type": "image/png", "Cache-Control": cache },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ z: string; x: string; y: string }> },
) {
  const { z: zs, x: xs, y: ys } = await params;
  const z = Number(zs);
  const x = Number(xs);
  const y = Number(ys);
  const valid =
    Number.isInteger(z) &&
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    z >= 0 &&
    z <= 18 &&
    x >= 0 &&
    y >= 0 &&
    x < 2 ** z &&
    y < 2 ** z;

  if (!valid) return new NextResponse(null, { status: 400 });

  const key = process.env.TOMTOM_API_KEY;
  if (!key) return png(new Uint8Array(EMPTY_PNG), "public, max-age=3600");

  try {
    const res = await fetch(
      `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/${z}/${x}/${y}.png?key=${key}&tileSize=256`,
      { next: { revalidate: 60 } },
    );
    if (!res.ok) throw new Error(`TomTom ${res.status}`);
    const body = await res.arrayBuffer();
    return png(body, "public, max-age=60, s-maxage=60, stale-while-revalidate=120");
  } catch {
    return png(new Uint8Array(EMPTY_PNG), "no-store");
  }
}
