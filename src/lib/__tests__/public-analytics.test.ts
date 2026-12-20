import { describe, expect, it } from "vitest";
import {
  buildPublicActivity,
  buildPublicAnalytics,
  istDayKey,
  istHourOfDay,
  type PublicCaseLike,
} from "@convex/lib/publicAnalytics";

// 22:00 IST on 20 Dec 2026.
const NOW = Date.parse("2026-12-20T16:30:00.000Z");
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function caseRow(overrides: Partial<PublicCaseLike> & { _id: string }): PublicCaseLike {
  return {
    status: "CLOSED",
    category: "cardiac",
    acuity: "critical",
    createdAt: NOW - HOUR,
    ...overrides,
  };
}

describe("public analytics aggregation (Convex helper)", () => {
  it("buckets timestamps in IST, not UTC", () => {
    // 18:30 UTC is already 00:00 IST the next day.
    const ms = Date.parse("2026-12-20T18:30:00.000Z");
    expect(istDayKey(ms)).toBe("2026-12-21");
    expect(istHourOfDay(ms)).toBe(0);
    expect(istHourOfDay(ms - 1)).toBe(23);
  });

  it("builds real daily, hourly, delta and response-time aggregates", () => {
    const cases: PublicCaseLike[] = [
      // today: created 21:00 IST, on scene +14m, handed off 21:33 IST
      caseRow({ _id: "c1", atSceneAt: NOW - HOUR + 14 * MIN, handoffCompletedAt: NOW - HOUR + 33 * MIN }),
      // today: created 20:00 IST, on scene +18m, closed 21:30 IST
      caseRow({ _id: "c2", createdAt: NOW - 2 * HOUR, atSceneAt: NOW - 2 * HOUR + 18 * MIN, closedAt: NOW - 30 * MIN }),
      // 3 days ago: 20 min response, resolved same day
      caseRow({
        _id: "c3",
        createdAt: NOW - 3 * DAY,
        atSceneAt: NOW - 3 * DAY + 20 * MIN,
        closedAt: NOW - 3 * DAY + 40 * MIN,
      }),
      // 8 days ago (previous 7-day window): 10 min response
      caseRow({
        _id: "c4",
        createdAt: NOW - 8 * DAY,
        atSceneAt: NOW - 8 * DAY + 10 * MIN,
        closedAt: NOW - 8 * DAY + 50 * MIN,
      }),
      // previous 24h window only
      caseRow({ _id: "c5", createdAt: NOW - 25 * HOUR }),
      // older than the 30-day window: ignored by daily and response stats
      caseRow({ _id: "c6", createdAt: NOW - 40 * DAY, atSceneAt: NOW - 40 * DAY + 5 * MIN }),
    ];

    const a = buildPublicAnalytics(cases, NOW);

    expect(a.daily).toHaveLength(30);
    expect(a.daily[0].day).toBe("2026-11-21");
    expect(a.daily[29]).toMatchObject({ day: "2026-12-20", incoming: 2, resolved: 2 });
    expect(a.daily.find((d) => d.day === "2026-12-17")).toMatchObject({ incoming: 1, resolved: 1 });
    expect(a.daily.find((d) => d.day === "2026-12-12")).toMatchObject({ incoming: 1, resolved: 1 });
    // 40 days ago is outside the 30-day window.
    expect(a.daily.reduce((s, d) => s + d.incoming, 0)).toBe(5);

    expect(a.hourly).toHaveLength(12);
    expect(a.hourly[0].hour).toBe(0);
    expect(a.hourly[11].hour).toBe(22);
    expect(a.hourly[10]).toEqual({ hour: 20, incoming: 2, resolved: 2 });
    expect(a.hourly[11]).toEqual({ hour: 22, incoming: 0, resolved: 0 });
    expect(a.hourly.reduce((s, h) => s + h.incoming, 0)).toBe(2);

    expect(a.newLast24h).toBe(2);
    expect(a.newPrev24h).toBe(1);

    // Response samples inside 30 days: 14, 18, 20 (last 7 days) and 10 (prior 7 days).
    expect(a.response.medianMin).toBe(16);
    expect(a.response.deltaPct).toBe(80);
    expect(a.response.trend).toHaveLength(12);
    expect(a.response.trend.at(-1)).toEqual({ day: "2026-12-20", medianMin: 16 });
    expect(a.response.trend.find((t) => t.day === "2026-12-17")?.medianMin).toBe(20);
    expect(a.response.trend.find((t) => t.day === "2026-12-12")?.medianMin).toBe(10);
    expect(a.response.trend.find((t) => t.day === "2026-12-19")?.medianMin).toBeNull();
  });

  it("returns nulls instead of invented values when there is nothing to aggregate", () => {
    const a = buildPublicAnalytics([], NOW);
    expect(a.daily.every((d) => d.incoming === 0 && d.resolved === 0)).toBe(true);
    expect(a.response.medianMin).toBeNull();
    expect(a.response.deltaPct).toBeNull();
    expect(a.newLast24h).toBe(0);
  });

  it("builds a newest-first activity feed without exposing case ids", () => {
    const c1 = caseRow({
      _id: "raw-case-id-1",
      createdAt: NOW - 60 * MIN,
      ambulanceAssignedAt: NOW - 55 * MIN,
      arrivedHospitalAt: NOW - 30 * MIN,
      handoffCompletedAt: NOW - 20 * MIN,
      locality: "Bandra West",
      wardCode: "H/W",
      destinationHospitalId: "h1",
      currentAmbulanceId: "a1",
    });
    // Future timestamps are ignored so the feed never shows events that have not happened.
    const c2 = caseRow({
      _id: "raw-case-id-2",
      createdAt: NOW - 10 * MIN,
      ambulanceAssignedAt: NOW + 5 * MIN,
      handoffCompletedAt: NOW + 30 * MIN,
    });
    const hospitalNames = new Map([["h1", "Lilavati"]]);
    const ambulanceCodes = new Map([["a1", "MH-01-AMB-06"]]);

    const events = buildPublicActivity([c1, c2], hospitalNames, ambulanceCodes, NOW);

    // c2's future dispatch/handoff events are skipped; c2's report (NOW-10m) is newest.
    expect(events.map((e) => e.kind)).toEqual([
      "reported",
      "resolved",
      "arrived",
      "dispatched",
      "reported",
    ]);
    expect(events[0].at).toBe(new Date(NOW - 10 * MIN).toISOString());
    expect(events[0].hospitalName).toBeNull();
    expect(events.every((e) => !e.id.includes("raw-case-id"))).toBe(true);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    const resolved = events.find((e) => e.kind === "resolved")!;
    expect(resolved).toMatchObject({
      at: new Date(NOW - 20 * MIN).toISOString(),
      locality: "Bandra West",
      wardCode: "H/W",
      hospitalName: "Lilavati",
      ambulanceCode: "MH-01-AMB-06",
      category: "cardiac",
      acuity: "critical",
    });
    expect(buildPublicActivity([c1, c2], hospitalNames, ambulanceCodes, NOW, 2)).toHaveLength(2);
  });
});
