import { query } from "./_generated/server";
import { requireDispatch } from "./lib/authz";
import { generalReadinessInputs, hospitalReadiness } from "./lib/readiness";

const DAY = 24 * 60 * 60 * 1000;

const ACTIVE = [
  "NEW",
  "TRIAGED",
  "MATCHING",
  "HOSPITAL_SELECTED",
  "AMBULANCE_ASSIGNED",
  "EN_ROUTE_TO_SCENE",
  "PATIENT_ONBOARD",
  "EN_ROUTE_TO_HOSPITAL",
  "ARRIVED",
  "BLOCKED",
  "REROUTING",
  "REQUIRES_REVIEW",
];

const iso = (ms: number | undefined | null) =>
  ms === undefined || ms === null ? null : new Date(ms).toISOString();

export const overview = query({
  args: {},
  handler: async (ctx) => {
    await requireDispatch(ctx);
    const now = Date.now();
    const since24h = now - DAY;
    const prev24h = now - 2 * DAY;

    const [cases, hospitals, resources, ambulances, events, preAlerts] =
      await Promise.all([
        ctx.db.query("emergencyCases").collect(),
        ctx.db.query("hospitals").collect(),
        ctx.db
          .query("hospitalResources")
          .withIndex("by_resource", (q) => q.eq("resourceKey", "icu_bed"))
          .collect(),
        ctx.db.query("ambulances").collect(),
        ctx.db.query("emergencyCaseEvents").withIndex("by_created").order("desc").take(24),
        ctx.db.query("preAlerts").collect(),
      ]);

    const allActiveCases = cases
      .filter((c) => ACTIVE.includes(c.status))
      .sort((a, b) => b.createdAt - a.createdAt);
    const activeCases = allActiveCases.slice(0, 60);
    const activeHospitals = hospitals.filter((h) => h.isActive);
    const activeAmbulances = ambulances.filter((a) => a.isActive);
    const recentCases = cases.filter((c) => c.createdAt >= since24h);
    const prevCount = cases.filter(
      (c) => c.createdAt >= prev24h && c.createdAt < since24h,
    ).length;
    const caseById = new Map(cases.map((c) => [c._id, c]));
    const pending = preAlerts.filter((p) => {
      if (!["SENT", "DELIVERED", "ACKNOWLEDGED"].includes(p.status)) return false;
      const c = caseById.get(p.caseId);
      return Boolean(c && !["CLOSED", "CANCELLED", "HANDOFF_COMPLETED"].includes(c.status));
    });

    const readinessInputs = await generalReadinessInputs(ctx);
    const readinessByHospital = new Map<
      string,
      { level: string; confidence: string; last: string | null }
    >();
    const readinessCounts = new Map<string, number>();
    for (const h of activeHospitals) {
      const r = await hospitalReadiness(
        ctx,
        h._id,
        readinessInputs.requirements,
        readinessInputs.kinds,
      );
      readinessByHospital.set(h._id, {
        level: r.level,
        confidence: r.confidence,
        last: r.last_reported_at,
      });
      readinessCounts.set(r.level, (readinessCounts.get(r.level) ?? 0) + 1);
    }

    const hospitalName = new Map(
      hospitals.map((h) => [h._id, h.shortName ?? h.name]),
    );
    const ambCallSign = new Map(ambulances.map((a) => [a._id, a.callSign]));
    const caseNumber = new Map(cases.map((c) => [c._id, c.caseNumber]));
    const hospitalById = new Map(hospitals.map((h) => [h._id, h]));

    const available = activeAmbulances.filter((a) => a.status === "available").length;
    const enRoute = activeAmbulances.filter((a) =>
      ["assigned", "en_route_to_scene", "transporting"].includes(a.status),
    ).length;
    const readyHospitals = activeHospitals.filter((h) => {
      const r = readinessByHospital.get(h._id);
      return r && (r.level === "ready" || r.level === "limited");
    }).length;

    const dispatchDeltas: number[] = [];
    for (const c of cases) {
      if (c.ambulanceAssignedAt === undefined) continue;
      if (c.createdAt < since24h) continue;
      const m = (c.ambulanceAssignedAt - c.createdAt) / 60_000;
      if (m >= 0 && m < 240) dispatchDeltas.push(m);
    }
    const avgDispatch = dispatchDeltas.length
      ? Math.round(
          (dispatchDeltas.reduce((a, b) => a + b, 0) / dispatchDeltas.length) * 10,
        ) / 10
      : null;

    const kpis = [
      {
        key: "active",
        label: "Active emergencies",
        value: allActiveCases.length,
        window: "Right now",
        comparison:
          prevCount > 0
            ? { label: "vs previous 24 h", delta: recentCases.length - prevCount }
            : null,
        hint: "Cases that have not reached handoff or been cancelled.",
        href: "/case-tracking?status=active",
      },
      {
        key: "available",
        label: "Ambulances available",
        value: available,
        window: "Right now",
        comparison: null,
        hint: "Vehicles currently reporting available status.",
        href: "/ambulances?status=available",
      },
      {
        key: "enroute",
        label: "Ambulances committed",
        value: enRoute,
        window: "Right now",
        comparison: null,
        hint: "Assigned, en route to scene, or transporting.",
        href: "/ambulances?status=committed",
      },
      {
        key: "ready",
        label: "Hospitals reporting capacity",
        value: readyHospitals,
        unit: `/ ${activeHospitals.length}`,
        window: "Last 30 min",
        comparison: null,
        hint: "Hospitals whose reported readiness is ready or limited and within the freshness window.",
        href: "/hospitals",
      },
      {
        key: "pending",
        label: "Pending hospital confirmations",
        value: pending.length,
        window: "Right now",
        comparison: null,
        hint: "Pre-alerts sent but not yet accepted by the receiving hospital.",
        href: "/pre-alerts",
      },
      {
        key: "dispatch",
        label: "Average dispatch-to-assignment",
        value: avgDispatch,
        unit: "min",
        window: "Last 24 h",
        comparison: null,
        hint: dispatchDeltas.length
          ? `Measured across ${dispatchDeltas.length} cases with an ambulance assignment.`
          : "No cases with an ambulance assignment in the last 24 hours.",
        href: "/analytics",
      },
    ];

    const alerts: Array<{
      id: string;
      kind: string;
      severity: string;
      title: string;
      detail: string;
      caseId?: string;
      hospitalId?: string;
      href: string;
      at: string;
    }> = [];

    for (const pa of pending) {
      const ageMin = (now - pa.createdAt) / 60_000;
      if (ageMin > 10) {
        alerts.push({
          id: `pa-${pa._id}`,
          kind: "no_confirmation",
          severity: ageMin > 20 ? "critical" : "warning",
          title: "No confirmation from receiving hospital",
          detail: `${caseNumber.get(pa.caseId) ?? "Case"} · ${
            hospitalById.get(pa.hospitalId)?.name ?? "hospital"
          } · waiting ${Math.round(ageMin)} min`,
          caseId: pa.caseId,
          hospitalId: pa.hospitalId,
          href: "/pre-alerts",
          at: new Date(pa.createdAt).toISOString(),
        });
      }
    }
    for (const h of activeHospitals) {
      const r = readinessByHospital.get(h._id);
      if (!r) continue;
      if (r.level === "stale" || r.level === "unknown") {
        alerts.push({
          id: `stale-${h._id}`,
          kind: "stale",
          severity: "warning",
          title: "Readiness data is stale",
          detail: `${h.shortName ?? h.name} has not reported capacity within its freshness window.`,
          hospitalId: h._id,
          href: `/hospitals/${h._id}`,
          at: iso(h.receivingStatusUpdatedAt) ?? new Date().toISOString(),
        });
      }
      if (h.receivingStatus === "diverting" || h.receivingStatus === "closed") {
        alerts.push({
          id: `cap-${h._id}`,
          kind: "capacity",
          severity: "critical",
          title: "Hospital not accepting emergencies",
          detail: `${h.shortName ?? h.name} is ${h.receivingStatus}.`,
          hospitalId: h._id,
          href: `/hospitals/${h._id}`,
          at: iso(h.receivingStatusUpdatedAt) ?? new Date().toISOString(),
        });
      }
    }
    for (const c of allActiveCases) {
      if (c.status === "BLOCKED") {
        alerts.push({
          id: `blocked-${c._id}`,
          kind: "blocked",
          severity: "critical",
          title: "Route blocked",
          detail: `${c.caseNumber} is blocked and needs a routing decision.`,
          caseId: c._id,
          href: `/emergencies/${c._id}`,
          at: new Date(c.createdAt).toISOString(),
        });
      }
      if (c.status === "REQUIRES_REVIEW") {
        alerts.push({
          id: `review-${c._id}`,
          kind: "delayed",
          severity: "warning",
          title: "Case requires review",
          detail: `${c.caseNumber} was flagged for dispatcher review.`,
          caseId: c._id,
          href: `/emergencies/${c._id}`,
          at: new Date(c.createdAt).toISOString(),
        });
      }
    }
    alerts.sort((a, b) =>
      a.severity === b.severity
        ? +new Date(b.at) - +new Date(a.at)
        : a.severity === "critical"
          ? -1
          : 1,
    );

    const hourBuckets = new Map<string, number>();
    for (let i = 23; i >= 0; i--) {
      hourBuckets.set(istHour(now - i * 60 * 60 * 1000), 0);
    }
    for (const c of recentCases) {
      const h = istHour(c.createdAt);
      if (hourBuckets.has(h)) hourBuckets.set(h, (hourBuckets.get(h) ?? 0) + 1);
    }

    const catCounts = new Map<string, number>();
    const wardCounts = new Map<string, number>();
    for (const c of recentCases) {
      catCounts.set(c.category, (catCounts.get(c.category) ?? 0) + 1);
      if (c.wardCode) wardCounts.set(c.wardCode, (wardCounts.get(c.wardCode) ?? 0) + 1);
    }

    const fleetCounts = new Map<string, number>();
    for (const a of activeAmbulances) {
      fleetCounts.set(a.status, (fleetCounts.get(a.status) ?? 0) + 1);
    }

    return {
      kpis,
      activeCases: activeCases.map((c) => ({
        id: c._id,
        caseNumber: c.caseNumber,
        category: c.category,
        status: c.status,
        acuity: c.acuity,
        wardCode: c.wardCode ?? null,
        locality: c.locality ?? null,
        createdAt: new Date(c.createdAt).toISOString(),
        hospitalName: c.destinationHospitalId
          ? hospitalName.get(c.destinationHospitalId) ?? null
          : null,
        ambulanceCallSign: c.currentAmbulanceId
          ? ambCallSign.get(c.currentAmbulanceId) ?? null
          : null,
        etaAt: iso(c.currentEtaAt),
        lat: c.lat,
        lon: c.lon,
      })),
      hospitals: activeHospitals.map((h) => {
        const r = readinessByHospital.get(h._id);
        const icu = resources.find((x) => x.hospitalId === h._id);
        return {
          id: h._id,
          name: h.name,
          shortName: h.shortName ?? null,
          wardCode: h.wardCode ?? null,
          locality: h.locality ?? null,
          type: h.hospitalType,
          receivingStatus: h.receivingStatus,
          readiness: r?.level ?? "unknown",
          confidence: r?.confidence ?? "unknown",
          icuAvailable: icu?.availableCount ?? null,
          icuTotal: icu?.totalCount ?? null,
          lastReportedAt: r?.last ?? iso(icu?.reportedAt),
          lat: h.lat,
          lon: h.lon,
        };
      }),
      ambulances: activeAmbulances.map((a) => ({
        id: a._id,
        callSign: a.callSign,
        status: a.status,
        category: a.vehicleCategory,
        gpsStatus: a.gpsStatus,
        lastLocationAt: iso(a.lastLocationAt),
        lat: a.lastLat ?? null,
        lon: a.lastLon ?? null,
        baseName: a.baseName ?? null,
        currentCaseId: a.currentCaseId ?? null,
      })),
      activity: events.map((e) => ({
        id: e._id,
        caseId: e.caseId,
        caseNumber: caseNumber.get(e.caseId) ?? "—",
        eventType: e.eventType,
        actorLabel: e.actorLabel ?? null,
        createdAt: new Date(e.createdAt).toISOString(),
        fromStatus: e.fromStatus ?? null,
        toStatus: e.toStatus ?? null,
      })),
      alerts: alerts.slice(0, 12),
      charts: {
        byHour: Array.from(hourBuckets, ([hour, count]) => ({ hour, count })),
        byCategory: Array.from(catCounts, ([category, count]) => ({ category, count })).sort(
          (a, b) => b.count - a.count,
        ),
        byWard: Array.from(wardCounts, ([ward, count]) => ({ ward, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
        readiness: Array.from(readinessCounts, ([level, count]) => ({ level, count })),
        fleet: Array.from(fleetCounts, ([status, count]) => ({ status, count })),
      },
      generatedAt: new Date(now).toISOString(),
    };
  },
});

function istHour(ms: number): string {
  const d = new Date(ms + 5.5 * 3600 * 1000);
  return String(d.getUTCHours()).padStart(2, "0");
}
