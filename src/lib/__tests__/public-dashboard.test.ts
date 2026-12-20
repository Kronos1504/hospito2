import { describe, expect, it } from "vitest";
import {
  buildIncidentRoutes,
  buildPublicDashboard,
  classifyHospitalCategory,
  deriveHospitalStatus,
  type DashboardSnapshot,
} from "@/lib/public-dashboard";

const NOW = new Date("2026-12-20T16:30:00.000Z");

const snapshot: DashboardSnapshot = {
  generatedAt: NOW.toISOString(),
  hospitals: [
    {
      id: "h1",
      name: "Lilavati Hospital and Research Centre",
      shortName: "Lilavati",
      locality: "Bandra West",
      wardCode: "H/W",
      type: "private",
      readiness: "stale",
      receivingStatus: "accepting",
      icuAvailable: 10,
      icuTotal: 24,
      lastReportedAt: "2026-12-17T06:00:00.000Z",
      lat: 19.05,
      lon: 72.83,
    },
    {
      id: "h2",
      name: "Lokmanya Tilak Municipal General Hospital (Sion)",
      shortName: null,
      locality: "Sion",
      wardCode: "F/N",
      type: "municipal",
      readiness: "stale",
      receivingStatus: "restricted",
      icuAvailable: 10,
      icuTotal: 24,
      lastReportedAt: "2026-12-17T06:00:00.000Z",
      lat: 19.036,
      lon: 72.859,
    },
    {
      id: "h3",
      name: "Kokilaben Dhirubhai Ambani Hospital",
      shortName: null,
      locality: "Andheri West",
      wardCode: "K/W",
      type: "private",
      readiness: "unavailable",
      receivingStatus: "diverting",
      icuAvailable: 6,
      icuTotal: 24,
      lastReportedAt: "2026-12-17T06:00:00.000Z",
      lat: 19.131,
      lon: 72.825,
    },
    {
      id: "h4",
      name: "Satyam Multispeciality Hospital and Trauma Centre",
      shortName: null,
      locality: "Thane",
      wardCode: null,
      type: "private",
      readiness: "stale",
      receivingStatus: "accepting",
      icuAvailable: 4,
      icuTotal: 24,
      lastReportedAt: "2026-12-17T06:00:00.000Z",
      lat: 19.19,
      lon: 72.97,
    },
    {
      id: "h5",
      name: "Asian Heart Institute",
      shortName: null,
      locality: "Bandra East",
      wardCode: "H/E",
      type: "trust",
      readiness: "stale",
      receivingStatus: "restricted",
      icuAvailable: 14,
      icuTotal: 24,
      lastReportedAt: "2026-12-17T06:00:00.000Z",
      lat: 19.065,
      lon: 72.861,
    },
    {
      id: "h6",
      name: "P.D. Hinduja National Hospital",
      shortName: null,
      locality: "Mahim",
      wardCode: "G/N",
      type: "private",
      readiness: "stale",
      receivingStatus: "accepting",
      icuAvailable: 12,
      icuTotal: 24,
      lastReportedAt: "2026-12-17T06:00:00.000Z",
      lat: 19.033,
      lon: 72.838,
    },
    {
      id: "h7",
      name: "Nowrosjee Wadia Maternity Hospital",
      shortName: null,
      locality: "Parel",
      wardCode: "F/S",
      type: "trust",
      readiness: "stale",
      receivingStatus: "unknown",
      icuAvailable: null,
      icuTotal: null,
      lastReportedAt: null,
      lat: 19.004,
      lon: 72.842,
    },
  ],
  fleet: { total: 6, available: 4, committed: 0, atHospital: 0, offline: 1, outOfService: 1 },
  activeCases: [
    {
      id: "c1",
      category: "cardiac",
      acuity: "critical",
      status: "EN_ROUTE_TO_HOSPITAL",
      locality: "Gaondevi Dongri",
      wardCode: "K/W",
      hospitalName: "Lilavati Hospital and Research Centre",
      ambulanceCode: "MH-01-AMB-06",
      etaAt: "2026-12-20T16:50:00.000Z",
      createdAt: "2026-12-20T15:30:00.000Z",
      provenance: "simulated",
    },
    {
      id: "c2",
      category: "stroke",
      acuity: "serious",
      status: "NEW",
      locality: null,
      wardCode: "F/N",
      hospitalName: null,
      etaAt: null,
      createdAt: "2026-12-18T00:00:00.000Z",
      provenance: "simulated",
    },
  ],
  activeCount: 3,
  analytics: {
    daily: Array.from({ length: 30 }, (_, i) => {
      const day = new Date(Date.UTC(2026, 10, 21) + i * 86_400_000).toISOString().slice(0, 10);
      return { day, incoming: i === 29 ? 4 : 2, resolved: 1 };
    }),
    hourly: Array.from({ length: 12 }, (_, i) => ({ hour: i * 2, incoming: i + 1, resolved: i })),
    newLast24h: 5,
    newPrev24h: 2,
    response: {
      medianMin: 12.5,
      deltaPct: -10,
      trend: [
        { day: "2026-12-19", medianMin: 13 },
        { day: "2026-12-20", medianMin: 12 },
      ],
    },
  },
  // Server returns events newest first.
  activity: [
    {
      id: "e4",
      kind: "resolved",
      at: "2026-12-20T16:20:00.000Z",
      category: "cardiac",
      acuity: "critical",
      locality: "Gaondevi Dongri",
      wardCode: "K/W",
      hospitalName: "Lilavati",
      ambulanceCode: "MH-01-AMB-06",
    },
    {
      id: "e3",
      kind: "arrived",
      at: "2026-12-20T16:10:00.000Z",
      category: "cardiac",
      acuity: "critical",
      locality: null,
      wardCode: "K/W",
      hospitalName: "Lilavati",
      ambulanceCode: "MH-01-AMB-06",
    },
    {
      id: "e2",
      kind: "dispatched",
      at: "2026-12-20T16:05:00.000Z",
      category: "cardiac",
      acuity: "critical",
      locality: "Gaondevi Dongri",
      wardCode: "K/W",
      hospitalName: null,
      ambulanceCode: "MH-01-AMB-06",
    },
    {
      id: "e1",
      kind: "reported",
      at: "2026-12-20T16:00:00.000Z",
      category: "cardiac",
      acuity: "critical",
      locality: "Gaondevi Dongri",
      wardCode: "K/W",
      hospitalName: null,
      ambulanceCode: null,
    },
  ],
};

describe("public dashboard data layer", () => {
  it("derives status from fresh readiness, else receiving status", () => {
    expect(deriveHospitalStatus("ready", "restricted")).toBe("ready");
    expect(deriveHospitalStatus("stale", "accepting")).toBe("ready");
    expect(deriveHospitalStatus("stale", "restricted")).toBe("limited");
    expect(deriveHospitalStatus("stale", "diverting")).toBe("unavailable");
    expect(deriveHospitalStatus("stale", "unknown")).toBe("unknown");
  });

  it("classifies hospital categories from the same dataset", () => {
    expect(classifyHospitalCategory("Satyam Multispeciality Hospital and Trauma Centre", "private")).toBe(
      "trauma",
    );
    expect(classifyHospitalCategory("Lokmanya Tilak Municipal General Hospital (Sion)", "municipal")).toBe(
      "general",
    );
    expect(classifyHospitalCategory("Asian Heart Institute", "trust")).toBe("specialty");
    expect(classifyHospitalCategory("Lilavati Hospital and Research Centre", "private")).toBe("multi");
  });

  it("keeps every dashboard figure consistent with the shared snapshot", () => {
    const data = buildPublicDashboard(snapshot, NOW);
    expect(data.available).toBe(true);
    expect(data.hospitals).toHaveLength(snapshot.hospitals.length);
    expect(data.stats.hospitals.total).toBe(snapshot.hospitals.length);
    expect(
      data.stats.hospitals.ready +
        data.stats.hospitals.limited +
        data.stats.hospitals.unavailable +
        data.stats.hospitals.unknown,
    ).toBe(snapshot.hospitals.length);
    expect(data.distribution.reduce((sum, d) => sum + d.count, 0)).toBe(snapshot.hospitals.length);
    expect(data.stats.emergencies.value).toBe(snapshot.activeCount);
    expect(data.emergencies).toHaveLength(snapshot.activeCases.length);
    expect(data.ambulances).toHaveLength(snapshot.fleet.total);
    expect(data.stats.ambulances.total).toBe(snapshot.fleet.total);
    expect(
      data.stats.ambulances.available +
        data.stats.ambulances.responding +
        data.ambulances.filter((a) => a.status === "offline" || a.status === "out_of_service").length,
    ).toBe(snapshot.fleet.total);
    expect(data.featuredIds.length).toBeLessThanOrEqual(5);
    expect(data.featuredIds).toContain("h1");

    // Ambulance assignment stays coherent with emergencies.
    const assigned = data.emergencies.filter((e) => e.ambulanceCode);
    expect(assigned.length).toBeGreaterThan(0);
    for (const e of assigned) {
      expect(data.ambulances.find((a) => a.code === e.ambulanceCode)?.caseId).toBe(e.id);
    }

    // Analytics come straight from the snapshot aggregates, not from invented numbers.
    expect(data.analytics["24h"]).toHaveLength(12);
    expect(data.analytics["24h"][0]).toEqual({ label: "12AM", incoming: 1, resolved: 0 });
    expect(data.analytics["24h"][11]).toEqual({ label: "10PM", incoming: 12, resolved: 11 });
    expect(data.analytics["7d"].map((p) => p.label)).toEqual([
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun",
    ]);
    expect(data.analytics["30d"]).toHaveLength(10);
    expect(data.analytics["30d"][0]).toEqual({ label: "21 Nov", incoming: 6, resolved: 3 });
    expect(data.analytics["30d"][9]).toEqual({ label: "18 Dec", incoming: 8, resolved: 3 });

    expect(data.stats.emergencies.delta).toBe(3);
    expect(data.stats.emergencies.trend).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(data.stats.responseTime).toEqual({ minutes: 12.5, deltaPct: -10, trend: [13, 12] });

    // Emergency timing uses the real case record: createdAt and etaAt.
    expect(data.emergencies[0].reportedAt).toBe("2026-12-20T15:30:00.000Z");
    expect(data.emergencies[0].etaMinutes).toBe(20);
    expect(data.emergencies[0].ambulanceCode).toBe("MH-01-AMB-06");
    expect(data.emergencies[1].etaMinutes).toBeNull();

    // Activity rows keep real timestamps, newest first, with human titles.
    const times = data.activity.map((a) => new Date(a.time).getTime());
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(data.activity.map((a) => a.title)).toEqual([
      "Patient handed off — Lilavati",
      "Ambulance arrived at hospital",
      "Ambulance MH-01-AMB-06 dispatched",
      "Emergency reported — Cardiac",
    ]);
    expect(data.activity[1].detail).toBe("Lilavati · Andheri West–Juhu");
    expect(data.activity[3].detail).toBe("Gaondevi Dongri · Critical severity");
  });

  it("degrades honestly when the backend omits analytics and activity", () => {
    const legacy: DashboardSnapshot = { ...snapshot, analytics: undefined, activity: undefined };
    const data = buildPublicDashboard(legacy, NOW);
    expect(data.available).toBe(true);
    expect(data.analytics).toEqual({ "24h": [], "7d": [], "30d": [] });
    expect(data.activity).toEqual([]);
    expect(data.stats.emergencies.delta).toBeNull();
    expect(data.stats.emergencies.trend).toEqual([]);
    expect(data.stats.responseTime).toEqual({ minutes: null, deltaPct: null, trend: [] });
    expect(data.stats.ambulances.trend).toEqual([]);
    expect(data.stats.hospitals.trend).toEqual([]);
    // Real case timestamps still drive the emergency rows.
    expect(data.emergencies[0].reportedAt).toBe("2026-12-20T15:30:00.000Z");
  });

  it("is deterministic for the same snapshot and day", () => {
    expect(buildPublicDashboard(snapshot, NOW)).toEqual(buildPublicDashboard(snapshot, NOW));
  });

  it("links emergencies to hospitals and draws curved routes", () => {
    const data = buildPublicDashboard(snapshot, NOW);
    expect(data.emergencies[0].hospitalId).toBe("h1");
    expect(data.emergencies[1].hospitalId).toBeNull();

    const routes = buildIncidentRoutes(data.emergencies, data.ambulances, data.hospitals);
    expect(routes).toHaveLength(1);
    expect(routes[0].kind).toBe("to_hospital");
    expect(routes[0].coordinates.length).toBeGreaterThan(10);
    expect(routes[0].coordinates[0][0]).toBeCloseTo(data.emergencies[0].lon, 3);
    expect(routes[0].coordinates.at(-1)?.[1]).toBeCloseTo(19.05, 3);
  });

  it("returns an honest empty state when the snapshot is unavailable", () => {
    const data = buildPublicDashboard(null, NOW);
    expect(data.available).toBe(false);
    expect(data.hospitals).toEqual([]);
    expect(data.stats.ambulances.total).toBe(0);
    expect(data.activity).toEqual([]);
  });
});
