import { query } from "./_generated/server";
import { v } from "convex/values";
import {
  currentUser,
  isDispatch,
  isHospitalUser,
  type SessionUser,
} from "./lib/authz";
import { generalReadinessInputs, hospitalReadiness } from "./lib/readiness";
import { buildPublicActivity, buildPublicAnalytics } from "./lib/publicAnalytics";

const iso = (ms: number | undefined | null) =>
  ms === undefined || ms === null ? null : new Date(ms).toISOString();

const ACTIVE_CASE_STATUSES = [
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

function canViewNetwork(user: SessionUser): boolean {
  return isDispatch(user) || isHospitalUser(user);
}

function visibleHospitalIds(user: SessionUser): Set<string> | null {
  return isDispatch(user) ? null : new Set(user.hospitalIds);
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user || !canViewNetwork(user)) throw new Error("Not authorized");

    const [hospitals, resources, incoming, inputs] = await Promise.all([
      ctx.db.query("hospitals").withIndex("by_name").order("asc").collect(),
      ctx.db
        .query("hospitalResources")
        .withIndex("by_resource", (q) => q.eq("resourceKey", "icu_bed"))
        .collect(),
      ctx.db.query("hospitalIncomingCases").collect(),
      generalReadinessInputs(ctx),
    ]);

    const allowedIds = visibleHospitalIds(user);
    const visible = hospitals.filter(
      (h) => h.isActive && (!allowedIds || allowedIds.has(h._id)),
    );

    const readiness = [];
    for (const h of visible) {
      const r = await hospitalReadiness(
        ctx,
        h._id,
        inputs.requirements,
        inputs.kinds,
      );
      readiness.push({
        id: h._id,
        level: r.level,
        confidence: r.confidence,
        last: r.last_reported_at,
        ef: r.essential_failures,
        eu: r.essential_unknown,
      });
    }
    const readinessById = new Map(readiness.map((r) => [r.id, r]));
    const incomingCounts = new Map<string, number>();
    for (const i of incoming) {
      if (i.status !== "expected") continue;
      incomingCounts.set(
        i.hospitalId,
        (incomingCounts.get(i.hospitalId) ?? 0) + 1,
      );
    }
    const resourceByHospital = new Map(resources.map((r) => [r.hospitalId, r]));

    return visible.map((h) => {
      const r = readinessById.get(h._id);
      const res = resourceByHospital.get(h._id);
      return {
        id: h._id,
        name: h.name,
        shortName: h.shortName ?? null,
        wardCode: h.wardCode ?? null,
        locality: h.locality ?? null,
        type: h.hospitalType,
        receivingStatus: h.receivingStatus,
        receivingStatusProvenance: h.receivingStatusProvenance,
        receivingUpdatedAt: iso(h.receivingStatusUpdatedAt),
        feedType: h.dataFeedType,
        verification: h.verificationStatus,
        readiness: r?.level ?? "unknown",
        confidence: r?.confidence ?? "unknown",
        essentialFailures: r?.ef ?? 0,
        essentialUnknown: r?.eu ?? 0,
        icuAvailable: res?.availableCount ?? null,
        icuTotal: res?.totalCount ?? null,
        lastReportedAt: r?.last ?? iso(res?.reportedAt),
        lat: h.lat,
        lon: h.lon,
        incomingCount: incomingCounts.get(h._id) ?? 0,
      };
    });
  },
});

export const names = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user || !canViewNetwork(user)) throw new Error("Not authorized");
    const rows = await ctx.db
      .query("hospitals")
      .withIndex("by_name")
      .order("asc")
      .collect();
    const allowedIds = visibleHospitalIds(user);
    return rows
      .filter((h) => h.isActive && (!allowedIds || allowedIds.has(h._id)))
      .map((h) => ({ id: h._id, name: h.name }));
  },
});

export const profile = query({
  args: { hospitalId: v.id("hospitals") },
  handler: async (ctx, { hospitalId }) => {
    const user = await currentUser(ctx);
    if (!user || !canViewNetwork(user)) throw new Error("Not authorized");

    const h = await ctx.db.get(hospitalId);
    if (!h) return null;

    const allowedIds = visibleHospitalIds(user);
    if (allowedIds && !allowedIds.has(hospitalId)) {
      throw new Error("Not authorized for this hospital");
    }

    const inputs = await generalReadinessInputs(ctx);

    const [caps, res, specs, equip, incoming, history, snapshots, catalog, readinessRaw, link] =
      await Promise.all([
        ctx.db
          .query("hospitalCapabilities")
          .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
          .collect(),
        ctx.db
          .query("hospitalResources")
          .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
          .collect(),
        ctx.db
          .query("hospitalSpecialists")
          .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
          .collect(),
        ctx.db
          .query("hospitalEquipment")
          .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
          .collect(),
        ctx.db
          .query("hospitalIncomingCases")
          .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
          .collect(),
        ctx.db
          .query("hospitalUpdateLog")
          .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
          .order("desc")
          .take(25),
        ctx.db
          .query("hospitalReadinessSnapshots")
          .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
          .order("desc")
          .take(24),
        ctx.db.query("capabilityCatalog").collect(),
        hospitalReadiness(ctx, hospitalId, inputs.requirements, inputs.kinds),
        ctx.db
          .query("hospitalUsers")
          .withIndex("by_user", (q) => q.eq("userId", user.userId))
          .collect(),
      ]);

    const label = new Map(catalog.map((c) => [c.key, c.label]));

    const incomingRows = await Promise.all(
      incoming
        .filter((i) => i.status === "expected" || i.status === "arrived")
        .map(async (i) => {
          const c = await ctx.db.get(i.caseId);
          const pre = i.preAlertId ? await ctx.db.get(i.preAlertId) : null;
          return {
            caseId: i.caseId,
            caseNumber: c?.caseNumber ?? "—",
            category: c?.category ?? "unknown",
            status: i.status,
            etaAt: iso(i.etaAt),
            preAlertStatus: pre?.status ?? null,
          };
        }),
    );

    const isAdmin = user.roles.includes("super_admin");
    const isHospital = isHospitalUser(user);
    const canEdit = isAdmin || (isHospital && link.some((l) => l.hospitalId === hospitalId));

    return {
      hospital: {
        id: h._id,
        name: h.name,
        shortName: h.shortName ?? null,
        address: h.address ?? null,
        wardCode: h.wardCode ?? null,
        locality: h.locality ?? null,
        type: h.hospitalType,
        typeProvenance: h.hospitalTypeProvenance,
        phone: h.phone ?? null,
        receivingStatus: h.receivingStatus,
        receivingNote: h.receivingStatusNote ?? null,
        receivingProvenance: h.receivingStatusProvenance,
        receivingUpdatedAt: iso(h.receivingStatusUpdatedAt),
        feedType: h.dataFeedType,
        simFeedState: h.simFeedState,
        verification: h.verificationStatus,
        freshnessMinutes: h.freshnessThresholdMinutes,
        sourceName: h.sourceName ?? null,
        sourceRef: h.sourceRef ?? null,
        sourceRetrievedAt: iso(h.sourceRetrievedAt),
        lat: h.lat,
        lon: h.lon,
      },
      readiness: readinessRaw,
      capabilities: caps.map((x) => ({
        key: x.capabilityKey,
        label: label.get(x.capabilityKey) ?? x.capabilityKey,
        status: x.status,
        provenance: x.provenance,
        verified: x.verified,
        reportedAt: iso(x.reportedAt),
        note: x.note ?? null,
      })),
      resources: res.map((x) => ({
        key: x.resourceKey,
        label: label.get(x.resourceKey) ?? x.resourceKey,
        available: x.availableCount ?? null,
        total: x.totalCount ?? null,
        provenance: x.provenance,
        verified: x.verified,
        reportedAt: iso(x.reportedAt),
      })),
      specialists: specs.map((x) => ({
        key: x.specialtyKey,
        label: label.get(x.specialtyKey) ?? x.specialtyKey,
        status: x.status,
        provenance: x.provenance,
        verified: x.verified,
        reportedAt: iso(x.reportedAt),
        onDuty: x.onDutyCount ?? null,
      })),
      equipment: equip.map((x) => ({
        key: x.equipmentKey,
        label: label.get(x.equipmentKey) ?? x.equipmentKey,
        status: x.status,
        provenance: x.provenance,
        verified: x.verified,
        reportedAt: iso(x.reportedAt),
        available: x.availableCount ?? null,
      })),
      incoming: incomingRows,
      history: history.map((x) => ({
        id: x._id as unknown as number,
        itemKey: x.itemKey,
        table: x.tableName,
        oldValue: x.oldValue ?? null,
        newValue: x.newValue ?? null,
        changedBy: x.changedByLabel ?? null,
        changedAt: new Date(x.changedAt).toISOString(),
        reason: x.reason ?? null,
      })),
      snapshots: snapshots.map((x) => ({
        capturedAt: new Date(x.capturedAt).toISOString(),
        level: x.overallLevel,
        icuAvailable: x.icuAvailable ?? null,
        specialists: x.specialistsAvailable ?? null,
      })),
      canEdit,
    };
  },
});

/**
 * Public, read-only network snapshot. Returns no patient identity, clinical
 * notes, case numbers, crew details or precise incident coordinates; analytics
 * are aggregate counts/medians and the activity feed carries only timestamps,
 * general areas and public facility/vehicle call signs.
 */
export const publicNetwork = query({
  args: {},
  handler: async (ctx) => {
    const [hospitals, resources, ambulances, cases, inputs] = await Promise.all([
      ctx.db.query("hospitals").withIndex("by_name").order("asc").collect(),
      ctx.db
        .query("hospitalResources")
        .withIndex("by_resource", (q) => q.eq("resourceKey", "icu_bed"))
        .collect(),
      ctx.db.query("ambulances").collect(),
      ctx.db.query("emergencyCases").withIndex("by_created").order("desc").collect(),
      generalReadinessInputs(ctx),
    ]);

    const activeHospitals = hospitals.filter((h) => h.isActive);
    const resourceByHospital = new Map(resources.map((r) => [r.hospitalId, r]));
    const hospitalName = new Map(hospitals.map((h) => [h._id, h.shortName ?? h.name]));
    const ambulanceCode = new Map(ambulances.map((a) => [a._id, a.callSign]));
    const nowMs = Date.now();

    const hospitalRows = [];
    for (const h of activeHospitals) {
      const r = await hospitalReadiness(ctx, h._id, inputs.requirements, inputs.kinds);
      const res = resourceByHospital.get(h._id);
      hospitalRows.push({
        id: h._id,
        name: h.name,
        shortName: h.shortName ?? null,
        locality: h.locality ?? null,
        wardCode: h.wardCode ?? null,
        type: h.hospitalType,
        readiness: r.level,
        confidence: r.confidence,
        receivingStatus: h.receivingStatus,
        icuAvailable: res?.availableCount ?? null,
        icuTotal: res?.totalCount ?? null,
        lastReportedAt: r.last_reported_at ?? iso(res?.reportedAt),
        lat: h.lat,
        lon: h.lon,
      });
    }

    const activeAmbulances = ambulances.filter((a) => a.isActive);
    const committedStatuses = ["assigned", "en_route_to_scene", "transporting"];
    const atHospitalStatuses = ["at_hospital", "returning"];
    const fleet = {
      total: activeAmbulances.length,
      available: activeAmbulances.filter((a) => a.status === "available").length,
      committed: activeAmbulances.filter((a) => committedStatuses.includes(a.status)).length,
      atHospital: activeAmbulances.filter((a) => atHospitalStatuses.includes(a.status)).length,
      offline: activeAmbulances.filter((a) => a.status === "offline").length,
      outOfService: activeAmbulances.filter(
        (a) =>
          !["available", "offline", ...committedStatuses, ...atHospitalStatuses].includes(
            a.status,
          ),
      ).length,
    };

    const activeCaseRows = cases.filter((c) => ACTIVE_CASE_STATUSES.includes(c.status));
    const activeCases = activeCaseRows.slice(0, 12).map((c) => ({
      id: c._id,
      category: c.category,
      acuity: c.acuity,
      status: c.status,
      locality: c.locality ?? null,
      wardCode: c.wardCode ?? null,
      hospitalName: c.destinationHospitalId
        ? hospitalName.get(c.destinationHospitalId) ?? null
        : null,
      ambulanceCode: c.currentAmbulanceId
        ? ambulanceCode.get(c.currentAmbulanceId) ?? null
        : null,
      etaAt: iso(c.currentEtaAt),
      createdAt: new Date(c.createdAt).toISOString(),
      provenance: c.provenance,
    }));

    const analytics = buildPublicAnalytics(cases, nowMs);
    const activity = buildPublicActivity(cases, hospitalName, ambulanceCode, nowMs);

    return {
      generatedAt: new Date().toISOString(),
      hospitals: hospitalRows,
      fleet,
      activeCases,
      activeCount: activeCaseRows.length,
      analytics,
      activity,
    };
  },
});
