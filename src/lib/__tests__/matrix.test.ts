import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("parseMatrix", () => {
  it("indexes successful cells by destination and keeps failures null", async () => {
    const { parseMatrix } = await import("@/lib/matrix");
    const cells = parseMatrix(
      {
        data: [
          {
            destinationIndex: 0,
            routeSummary: { lengthInMeters: 4200, travelTimeInSeconds: 780 },
          },
          {
            destinationIndex: 2,
            detailedError: { code: "NO_ROUTE_FOUND" },
          },
          {
            destinationIndex: 1,
            routeSummary: { lengthInMeters: 9100, travelTimeInSeconds: 1500 },
          },
        ],
      },
      3,
    );
    expect(cells).toHaveLength(3);
    expect(cells[0]).toEqual({ distanceM: 4200, durationS: 780 });
    expect(cells[1]).toEqual({ distanceM: 9100, durationS: 1500 });
    expect(cells[2]).toBeNull();
  });

  it("ignores out-of-range or incomplete cells", async () => {
    const { parseMatrix } = await import("@/lib/matrix");
    const cells = parseMatrix(
      {
        data: [
          { destinationIndex: 5, routeSummary: { lengthInMeters: 1, travelTimeInSeconds: 1 } },
          { destinationIndex: 0, routeSummary: { lengthInMeters: 1 } },
        ],
      },
      2,
    );
    expect(cells).toEqual([null, null]);
  });
});

describe("multi-provider matrix parsers", () => {
  it("indexes TomTom cells by origin and destination", async () => {
    const { parseTomTomMatrix } = await import("@/lib/matrix");
    const cells = parseTomTomMatrix(
      {
        data: [
          { originIndex: 1, destinationIndex: 0, routeSummary: { lengthInMeters: 3000, travelTimeInSeconds: 600 } },
          { originIndex: 0, destinationIndex: 0, routeSummary: { lengthInMeters: 1000, travelTimeInSeconds: 200 } },
          { originIndex: 2, destinationIndex: 0, detailedError: { code: "NO_ROUTE_FOUND" } },
        ],
      },
      2,
      1,
    );
    expect(cells).toEqual([
      [{ distanceM: 1000, durationS: 200 }],
      [{ distanceM: 3000, durationS: 600 }],
    ]);
  });

  it("reads Mapbox rows as sources and keeps null pairs empty", async () => {
    const { parseMapboxMatrix } = await import("@/lib/matrix");
    const cells = parseMapboxMatrix(
      {
        code: "Ok",
        durations: [[0, 600], [null, 420]],
        distances: [[0, 5000], [null, 3100]],
      },
      2,
      2,
    );
    expect(cells[0][1]).toEqual({ distanceM: 5000, durationS: 600 });
    expect(cells[1][0]).toBeNull();
    expect(cells[1][1]).toEqual({ distanceM: 3100, durationS: 420 });
  });

  it("parses OSRM table responses and rejects failures", async () => {
    const { parseOsrmTable } = await import("@/lib/matrix");
    const cells = parseOsrmTable(
      { code: "Ok", durations: [[617.2], [null]], distances: [[10413.4], [null]] },
      2,
      1,
    );
    expect(cells?.[0][0]).toEqual({ distanceM: 10413.4, durationS: 617.2 });
    expect(cells?.[1][0]).toBeNull();
    expect(parseOsrmTable({ code: "InvalidQuery" }, 1, 1)).toBeNull();
    expect(parseOsrmTable(null, 1, 1)).toBeNull();
  });

  it("converts Valhalla kilometres to metres", async () => {
    const { parseValhallaMatrix } = await import("@/lib/matrix");
    const cells = parseValhallaMatrix(
      {
        sources_to_targets: [
          [{ time: 1553, distance: 10.414 }],
          [{ time: null, distance: null }],
        ],
      },
      2,
      1,
    );
    expect(cells?.[0][0]).toEqual({ distanceM: 10414, durationS: 1553 });
    expect(cells?.[1][0]).toBeNull();
    expect(parseValhallaMatrix(null, 1, 1)).toBeNull();
  });
});
