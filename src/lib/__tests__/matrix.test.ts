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
