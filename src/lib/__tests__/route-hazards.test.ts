import { describe, expect, it } from "vitest";
import { evaluateRouteHazards, type HazardCircle } from "@/lib/route-hazards";

const hazard: HazardCircle = {
  id: "flood", title: "Flooded road", severity: "impassable",
  lat: 19.075, lon: 72.875, affected_radius_m: 100,
};
const direct: [number, number][] = [[72.87, 19.075], [72.88, 19.075]];
const detour: [number, number][] = [[72.87, 19.075], [72.875, 19.078], [72.88, 19.075]];

describe("route hazard evaluation", () => {
  it("blocks a crossing even when no route vertex is inside the circle", () => {
    const result = evaluateRouteHazards(direct, [hazard]);
    expect(result.blocked).toBe(true);
    expect(result.impacts[0].delay_minutes).toBe(0);
  });
  it("accepts a clear alternative", () => {
    expect(evaluateRouteHazards(detour, [hazard])).toEqual({ blocked: false, impacts: [] });
  });
  it("requires verification when geometry is unavailable", () => {
    expect(evaluateRouteHazards(undefined, [hazard]).blocked).toBe(true);
    expect(evaluateRouteHazards([[NaN, 19], [72, 19]], [hazard]).blocked).toBe(true);
  });
  it("keeps moderate delays separate from exclusions", () => {
    const result = evaluateRouteHazards(direct, [{ ...hazard, severity: "moderate" }]);
    expect(result.blocked).toBe(false);
    expect(result.impacts[0].delay_minutes).toBe(2);
  });
  it("ignores hazards outside the route", () => {
    expect(evaluateRouteHazards(direct, [{ ...hazard, lat: 19.09 }]).blocked).toBe(false);
  });
});
