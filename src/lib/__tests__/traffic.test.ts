import { describe, expect, it, vi } from "vitest";

// traffic.ts is server-only; the marker import is a no-op under test.
vi.mock("server-only", () => ({}));

describe("tomtomIncidentsToHazards", () => {
  it("maps a live incident to the hazard shape", async () => {
    const { tomtomIncidentsToHazards } = await import("@/lib/traffic");
    const hazards = tomtomIncidentsToHazards([
      {
        geometry: {
          type: "LineString",
          coordinates: [
            [72.88, 19.07],
            [72.89, 19.08],
          ],
        },
        properties: {
          id: "abc",
          iconCategory: 8,
          magnitudeOfDelay: 3,
          startTime: "2026-12-11T10:00:00+05:30",
          from: "Hindmata",
          to: "Sion",
          length: 400,
          delay: 180,
          events: [{ description: "Closed due to roadworks" }],
        },
      },
    ]);

    expect(hazards).toHaveLength(1);
    const h = hazards[0];
    expect(h.id).toBe("tomtom-abc");
    expect(h.type).toBe("road_closure");
    expect(h.severity).toBe("high");
    expect(h.lat).toBe(19.07);
    expect(h.lon).toBe(72.88);
    expect(h.source).toBe("tomtom");
    expect(h.description).toContain("3 min delay");
  });

  it("maps flooding and minor severity", async () => {
    const { tomtomIncidentsToHazards } = await import("@/lib/traffic");
    const [h] = tomtomIncidentsToHazards([
      {
        geometry: { type: "Point", coordinates: [72.9, 19.1] },
        properties: { id: "flood", iconCategory: 11, magnitudeOfDelay: 1 },
      },
    ]);
    expect(h.type).toBe("flooding");
    expect(h.severity).toBe("low");
  });

  it("skips incidents with no usable point", async () => {
    const { tomtomIncidentsToHazards } = await import("@/lib/traffic");
    expect(tomtomIncidentsToHazards([{ properties: { id: "x" } }])).toEqual([]);
    expect(tomtomIncidentsToHazards(undefined)).toEqual([]);
  });
});
