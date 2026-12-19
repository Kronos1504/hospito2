import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(), mutation: vi.fn(), route: vi.fn(), matrix: vi.fn(), conditions: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@convex/_generated/api", () => ({ api: { matching: { candidates: "candidates", recordMatchingRun: "record" } } }));
vi.mock("@/lib/convex/server", () => ({ serverQuery: mocks.query, serverMutation: mocks.mutation }));
vi.mock("@/lib/routing", async () => ({ route: mocks.route, ...await import("@/lib/geo") }));
vi.mock("@/lib/matrix", () => ({ matrix: mocks.matrix }));
vi.mock("@/lib/traffic", () => ({ getLiveIncidentFeed: async () => ({ state: "not_configured", closures: [] }) }));
vi.mock("@/lib/conditions", () => ({
  getEtaConditions: mocks.conditions,
  conditionMultiplier: () => 1,
}));

import { matchHospitals } from "@/lib/matching";

const origin = { lat: 19.075, lon: 72.87 };
const hospital = (id: string, eligible: boolean, lon: number) => ({
  hospital_id: id, name: id, lat: 19.075, lon, straight_line_m: 1000,
  eligible, eligibility: eligible ? "eligible" : "ineligible",
  readiness: { level: eligible ? "ready" : "unavailable", confidence: "simulated", essential_unknown: 0 },
  verification_status: "simulated",
});
const direct = [[72.87, 19.075], [72.88, 19.075]];
const clear = [[72.87, 19.075], [72.875, 19.078], [72.88, 19.075]];
const route = (geometry: number[][]) => ({
  provider: "osrm_public", trafficAware: false, degraded: false,
  alternatives: [{ distanceM: 1500, durationS: 300, geometry, summary: "fastest", weight: 300 }],
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.matrix.mockResolvedValue(null);
  mocks.conditions.mockResolvedValue({ applied: false, trafficAware: false, peak: { factor: 0 }, weather: { factor: 0 }, notes: [] });
  mocks.mutation.mockResolvedValue({ matching_run_id: "run" });
});

describe("synthetic matching and reassessment", () => {
  it("excludes an unready hospital, recommends a ready one, then removes it after capacity loss", async () => {
    const a = hospital("A", false, 72.879);
    const b = hospital("B", true, 72.88);
    mocks.query.mockResolvedValueOnce({ case_id: "case", origin, category: "trauma", radius_m: 12000, requirements: [], candidates: [a, b] })
      .mockResolvedValueOnce({ case_id: "case", origin, category: "trauma", radius_m: 12000, requirements: [], candidates: [a, hospital("B", false, 72.88)] });
    mocks.route.mockResolvedValue(route(direct));
    const initial = await matchHospitals("case");
    expect(initial.recommended?.hospital_id).toBe("B");
    expect(initial.candidates.find(c => c.hospital_id === "A")?.rank).toBeNull();
    const after = await matchHospitals("case");
    expect(after.recommended).toBeNull();
    expect(mocks.mutation).toHaveBeenCalledTimes(2);
  });

  it("selects a clear route alternative and excludes a hospital when all routes cross an impassable hazard", async () => {
    const raw = {
      case_id: "case", origin, category: "trauma", radius_m: 12000, requirements: [],
      candidates: [hospital("B", true, 72.88)],
      hazards: [{ id: "flood", title: "Flood", severity: "impassable", lat: 19.075, lon: 72.875, affected_radius_m: 100 }],
    };
    mocks.query.mockResolvedValue(raw);
    mocks.route.mockResolvedValueOnce({ ...route(direct), alternatives: [...route(direct).alternatives, ...route(clear).alternatives] })
      .mockResolvedValueOnce(route(direct));
    const first = await matchHospitals("case");
    expect(first.recommended?.route_geometry).toEqual(clear);
    const second = await matchHospitals("case");
    expect(second.recommended).toBeNull();
    expect(second.candidates[0].route_blocked).toBe(true);
  });
});
