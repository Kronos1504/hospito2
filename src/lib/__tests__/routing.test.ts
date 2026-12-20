import { describe, expect, it, vi } from "vitest";
import { haversineKm, estimateMinutes } from "@/lib/geo";

// routing.ts is server-only; the marker import is a no-op under test.
vi.mock("server-only", () => ({}));

/**
 * The routing module's pure helpers. The network call itself is exercised in the
 * end-to-end scenario, not here.
 */

describe("haversineKm", () => {
  it("returns ~0 for the same point", () => {
    const p = { lat: 19.076, lon: 72.8777 };
    expect(haversineKm(p, p)).toBeLessThan(0.001);
  });

  it("matches a known Mumbai distance", () => {
    // Andheri station to Sion hospital is roughly 11-12 km straight line.
    const andheri = { lat: 19.1197, lon: 72.8466 };
    const sion = { lat: 19.0364, lon: 72.8592 };
    const km = haversineKm(andheri, sion);
    expect(km).toBeGreaterThan(8);
    expect(km).toBeLessThan(13);
  });

  it("is symmetric", () => {
    const a = { lat: 19.1, lon: 72.8 };
    const b = { lat: 19.2, lon: 72.9 };
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 6);
  });
});

describe("estimateMinutes", () => {
  it("never returns less than 2 minutes", () => {
    expect(estimateMinutes(0)).toBe(2);
    expect(estimateMinutes(0.1)).toBe(2);
  });

  it("scales with distance", () => {
    expect(estimateMinutes(10)).toBeGreaterThan(estimateMinutes(5));
  });

  it("applies a road factor above straight-line distance", () => {
    // 10 km straight line at 22 km/h with a 1.35 road factor is ~37 min.
    const mins = estimateMinutes(10);
    expect(mins).toBeGreaterThan(30);
    expect(mins).toBeLessThan(45);
  });
});

describe("tomtomAlternatives", () => {
  it("maps TomTom points to [lon, lat] and keeps the traffic duration", async () => {
    const { tomtomAlternatives } = await import("@/lib/routing");
    const alts = tomtomAlternatives([
      {
        summary: { lengthInMeters: 4200, travelTimeInSeconds: 900 },
        legs: [
          {
            points: [
              { latitude: 19.1, longitude: 72.8 },
              { latitude: 19.2, longitude: 72.9 },
            ],
          },
        ],
      },
    ]);
    expect(alts).toHaveLength(1);
    expect(alts[0].durationS).toBe(900);
    expect(alts[0].distanceM).toBe(4200);
    expect(alts[0].geometry).toEqual([
      [72.8, 19.1],
      [72.9, 19.2],
    ]);
  });

  it("drops routes with no geometry", async () => {
    const { tomtomAlternatives } = await import("@/lib/routing");
    expect(tomtomAlternatives([{ summary: { lengthInMeters: 10 } }])).toEqual([]);
    expect(tomtomAlternatives(undefined)).toEqual([]);
  });
});

function encodePolyline(points: [number, number][], precision = 6): string {
  const factor = 10 ** precision;
  const enc = (value: number) => {
    let n = value < 0 ? ~(value << 1) : value << 1;
    let out = "";
    while (n >= 0x20) {
      out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    return out + String.fromCharCode(n + 63);
  };
  let prevLat = 0;
  let prevLng = 0;
  let out = "";
  for (const [lon, lat] of points) {
    const latE6 = Math.round(lat * factor);
    const lngE6 = Math.round(lon * factor);
    out += enc(latE6 - prevLat) + enc(lngE6 - prevLng);
    prevLat = latE6;
    prevLng = lngE6;
  }
  return out;
}

describe("mapboxAlternatives", () => {
  it("keeps traffic-aware duration and lon/lat geometry", async () => {
    const { mapboxAlternatives } = await import("@/lib/routing");
    const alts = mapboxAlternatives([
      {
        distance: 4200.4,
        duration: 899.6,
        geometry: { coordinates: [[72.8, 19.1], [72.9, 19.2]] },
      },
    ]);
    expect(alts).toHaveLength(1);
    expect(alts[0].distanceM).toBe(4200);
    expect(alts[0].durationS).toBe(900);
    expect(alts[0].geometry).toEqual([[72.8, 19.1], [72.9, 19.2]]);
  });

  it("drops incomplete or empty routes", async () => {
    const { mapboxAlternatives } = await import("@/lib/routing");
    expect(mapboxAlternatives([{ distance: 10 }, { duration: 5 }])).toEqual([]);
    expect(mapboxAlternatives(undefined)).toEqual([]);
  });
});

describe("valhalla routes", () => {
  const points: [number, number][] = [[72.8777, 19.076], [72.8679, 19.0974]];

  it("decodes a precision-6 polyline round trip", async () => {
    const { decodePolyline } = await import("@/lib/routing");
    const decoded = decodePolyline(encodePolyline(points), 6);
    expect(decoded).toHaveLength(2);
    expect(decoded[0][0]).toBeCloseTo(points[0][0], 5);
    expect(decoded[0][1]).toBeCloseTo(points[0][1], 5);
    expect(decoded[1][0]).toBeCloseTo(points[1][0], 5);
    expect(decoded[1][1]).toBeCloseTo(points[1][1], 5);
  });

  it("maps a Valhalla trip summary and shape to a route alternative", async () => {
    const { valhallaAlternative } = await import("@/lib/routing");
    const shape = encodePolyline(points);
    const alts = valhallaAlternative({
      trip: { summary: { time: 629.4, length: 5.627 }, legs: [{ shape }] },
    });
    expect(alts).toHaveLength(1);
    expect(alts[0].durationS).toBe(629);
    expect(alts[0].distanceM).toBe(5627);
    expect(alts[0].geometry[0][0]).toBeCloseTo(72.8777, 4);
  });

  it("drops empty Valhalla responses", async () => {
    const { valhallaAlternative } = await import("@/lib/routing");
    expect(valhallaAlternative(null)).toEqual([]);
    expect(valhallaAlternative({ trip: { summary: { time: 10, length: 1 } } })).toEqual([]);
  });
});

describe("parseValhallaIsochrone", () => {
  it("returns the outer ring and closes it", async () => {
    const { parseValhallaIsochrone } = await import("@/lib/valhalla");
    const ring = parseValhallaIsochrone({
      features: [{ geometry: { coordinates: [[[72.8, 19.0], [72.9, 19.0], [72.9, 19.1]]] } }],
    });
    expect(ring).toHaveLength(4);
    expect(ring?.[0]).toEqual([72.8, 19.0]);
    expect(ring?.[3]).toEqual([72.8, 19.0]);
  });

  it("rejects missing or malformed polygons", async () => {
    const { parseValhallaIsochrone } = await import("@/lib/valhalla");
    expect(parseValhallaIsochrone(null)).toBeNull();
    expect(parseValhallaIsochrone({ features: [{ geometry: { coordinates: [] } }] })).toBeNull();
    expect(
      parseValhallaIsochrone({ features: [{ geometry: { coordinates: [[["bad", 1]]] } }] }),
    ).toBeNull();
  });
});
