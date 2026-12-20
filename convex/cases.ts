import { query } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  canViewCase,
  canViewPatientIdentity,
  currentUser,
  isDispatch,
  isHospitalUser,
  requireDispatch,
  requireUser,
} from "./lib/authz";

const iso = (ms: number | undefined | null) =>
  ms === undefined || ms === null ? null : new Date(ms).toISOString();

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

export const list = query({
  args: {
    filters: v.object({
      q: v.optional(v.string()),
      category: v.optional(v.string()),
      status: v.optional(v.string()),
      ward: v.optional(v.string()),
      hospitalId: v.optional(v.id("hospitals")),
      from: v.optional(v.string()),
      to: v.optional(v.string()),
      limit: v.optional(v.number()),
    }),
  },
  handler: async (ctx, { filters }) => {
    const user = await requireUser(ctx);
    const dispatch = isDispatch(user);
    const hospitalViewer = isHospitalUser(user);
    const crewViewer = user.isActive && user.roles.includes("ambulance_crew");
    if (!dispatch && !hospitalViewer && !crewViewer) {
      throw new Error("Not authorized");
    }

    // Non-dispatch users only receive cases linked to their hospital or vehicles.
    let allowedCaseIds: Set<string> | null = null;
    if (!dispatch) {
      allowedCaseIds = new Set<string>();
      if (hospitalViewer) {
        for (const hospitalId of user.hospitalIds) {
          const incoming = await ctx.db
            .query("hospitalIncomingCases")
            .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
            .collect();
          for (const row of incoming) allowedCaseIds.add(row.caseId);
          const destined = await ctx.db
            .query("emergencyCases")
            .withIndex("by_destination", (q) =>
              q.eq("destinationHospitalId", hospitalId),
            )
            .collect();
          for (const row of destined) allowedCaseIds.add(row._id);
        }
      }
      if (crewViewer) {
        for (const ambulanceId of user.ambulanceIds) {
          const assignments = await ctx.db
            .query("ambulanceAssignments")
            .withIndex("by_ambulance", (q) => q.eq("ambulanceId", ambulanceId))
            .collect();
          for (const row of assignments) allowedCaseIds.add(row.caseId);
        }
      }
      if (allowedCaseIds.size === 0) return [];
    }

    // Dispatch uses the newest page; scoped users load their linked cases directly
    // so older linked cases are not lost behind the global recency limit.
    const scopedDocs = allowedCaseIds
      ? await Promise.all(
          Array.from(allowedCaseIds, (id) =>
            ctx.db.get(id as Id<"emergencyCases">),
          ),
        )
      : null;
    const rows: Doc<"emergencyCases">[] = scopedDocs
      ? scopedDocs
          .filter((c): c is Doc<"emergencyCases"> => c !== null)
          .sort((a, b) => b.createdAt - a.createdAt)
      : await ctx.db
          .query("emergencyCases")
          .withIndex("by_created")
          .order("desc")
          .take(filters.limit ?? 200);

    const hospitals = await ctx.db.query("hospitals").collect();
    const hospitalName = new Map(hospitals.map((h) => [h._id, h.name]));
    const ambulances = await ctx.db.query("ambulances").collect();
    const callSign = new Map(ambulances.map((a) => [a._id, a.callSign]));

    return rows
      .filter((c) => {
        if (allowedCaseIds && !allowedCaseIds.has(c._id)) return false;
        if (filters.category && filters.category !== "all" && c.category !== filters.category) return false;
        if (filters.ward && filters.ward !== "all" && c.wardCode !== filters.ward) return false;
        if (filters.hospitalId && c.destinationHospitalId !== filters.hospitalId) return false;
        if (filters.from && c.createdAt < Date.parse(filters.from)) return false;
        if (filters.to && c.createdAt > Date.parse(filters.to)) return false;
        if (filters.q && !c.caseNumber.toLowerCase().includes(filters.q.toLowerCase())) return false;
        if (filters.status && filters.status !== "all") {
          if (filters.status === "active") {
            if (!ACTIVE.includes(c.status)) return false;
          } else if (filters.status === "completed") {
            if (!["HANDOFF_COMPLETED", "CLOSED"].includes(c.status)) return false;
          } else if (c.status !== filters.status) return false;
        }
        return true;
      })
      .slice(0, filters.limit ?? 200)
      .map((c) => ({
        id: c._id,
        caseNumber: c.caseNumber,
        category: c.category,
        status: c.status,
        acuity: c.acuity,
        wardCode: c.wardCode ?? null,
        locality: c.locality ?? null,
        address: c.incidentAddress ?? null,
        createdAt: new Date(c.createdAt).toISOString(),
        updatedAt: new Date(c.updatedAt).toISOString(),
        hospitalName: c.destinationHospitalId
          ? hospitalName.get(c.destinationHospitalId) ?? null
          : null,
        ambulanceCallSign: c.currentAmbulanceId
          ? callSign.get(c.currentAmbulanceId) ?? null
          : null,
        etaAt: iso(c.currentEtaAt),
        provenance: c.provenance,
      }));
  },
});

export const wards = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("wards").collect();
    return rows
      .map((w) => ({ code: w.code, name: w.name }))
      .sort((a, b) => a.code.localeCompare(b.code));
  },
});

export const detail = query({
  args: { caseId: v.id("emergencyCases") },
  handler: async (ctx, { caseId }) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) throw new Error("Not authorized");
    const c = await ctx.db.get(caseId);
    if (!c) return null;
    return {
      id: c._id,
      caseNumber: c.caseNumber,
      status: c.status,
      previousStatus: c.previousStatus ?? null,
      transferPending: c.transferPending ?? false,
      category: c.category,
      acuity: c.acuity,
      address: c.incidentAddress ?? null,
      landmark: c.incidentLandmark ?? null,
      wardCode: c.wardCode ?? null,
      locality: c.locality ?? null,
      locationConfirmed: c.locationConfirmed,
      ageYears: c.patientAgeYears ?? null,
      ageGroup: c.patientAgeGroup,
      sex: c.patientSex,
      description: c.description ?? null,
      symptoms: c.reportedSymptoms,
      observations: c.observations ?? null,
      ambulanceRequirement: c.ambulanceRequirement ?? null,
      requirementsConfirmed: c.requirementsConfirmed,
      destinationHospitalId: c.destinationHospitalId ?? null,
      destinationApprovedAt: iso(c.destinationApprovedAt),
      currentAmbulanceId: c.currentAmbulanceId ?? null,
      etaAt: iso(c.currentEtaAt),
      sceneEtaAt: iso(c.sceneEtaAt),
      etaUpdatedAt: iso(c.etaUpdatedAt),
      createdAt: new Date(c.createdAt).toISOString(),
      updatedAt: new Date(c.updatedAt).toISOString(),
      reviewReason: c.reviewReason ?? null,
      cancelReason: c.cancelReason ?? null,
      provenance: c.provenance,
      isSimulated: c.isSimulated,
      canViewIdentity: await canViewPatientIdentity(ctx, user, caseId),
      lat: c.lat,
      lon: c.lon,
      milestones: {
        triaged: iso(c.triagedAt),
        matching: iso(c.matchingStartedAt),
        hospitalSelected: iso(c.hospitalSelectedAt),
        ambulanceAssigned: iso(c.ambulanceAssignedAt),
        enRouteScene: iso(c.enRouteSceneAt),
        atScene: iso(c.atSceneAt),
        patientOnboard: iso(c.patientOnboardAt),
        enRouteHospital: iso(c.enRouteHospitalAt),
        arrived: iso(c.arrivedHospitalAt),
        handoff: iso(c.handoffCompletedAt),
        closed: iso(c.closedAt),
      },
    };
  },
});

export const requirements = query({
  args: { caseId: v.id("emergencyCases") },
  handler: async (ctx, { caseId }) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) throw new Error("Not authorized");
    const [rows, catalog] = await Promise.all([
      ctx.db
        .query("emergencyRequirements")
        .withIndex("by_case", (q) => q.eq("caseId", caseId))
        .collect(),
      ctx.db.query("capabilityCatalog").collect(),
    ]);
    const meta = new Map(catalog.map((c) => [c.key, c]));
    return rows.map((r) => {
      const cat = meta.get(r.capabilityKey);
      return {
        key: r.capabilityKey,
        label: cat?.label ?? r.capabilityKey,
        kind: cat?.kind ?? "facility",
        level: r.requirementLevel,
        min: r.minQuantity,
        source: r.source,
        confirmed: r.confirmed,
        rationale: null,
      };
    });
  },
});

export const timeline = query({
  args: { caseId: v.id("emergencyCases") },
  handler: async (ctx, { caseId }) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) throw new Error("Not authorized");
    const rows = await ctx.db
      .query("emergencyCaseEvents")
      .withIndex("by_case", (q) => q.eq("caseId", caseId))
      .order("asc")
      .collect();
    return rows.map((e) => ({
      id: e._id,
      event_type: e.eventType,
      from_status: e.fromStatus ?? null,
      to_status: e.toStatus ?? null,
      actor_label: e.actorLabel ?? null,
      payload: e.payload ?? {},
      created_at: new Date(e.createdAt).toISOString(),
    }));
  },
});

export const routes = query({
  args: { caseId: v.id("emergencyCases") },
  handler: async (ctx, { caseId }) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) throw new Error("Not authorized");
    const rows = await ctx.db
      .query("routeSnapshots")
      .withIndex("by_case", (q) => q.eq("caseId", caseId))
      .order("desc")
      .collect();
    return rows.map((r) => ({
      id: r._id,
      leg: r.leg,
      provider: r.provider,
      distance_m: r.distanceM ?? null,
      duration_s: r.durationS ?? null,
      eta_at: iso(r.etaAt),
      traffic_aware: r.trafficAware,
      confidence: r.confidence,
      source: r.source,
      computed_at: new Date(r.computedAt).toISOString(),
      is_current: r.isCurrent,
      hazards_considered: r.hazardsConsidered ?? [],
      note: r.note ?? null,
    }));
  },
});

export const matchingRuns = query({
  args: { caseId: v.id("emergencyCases") },
  handler: async (ctx, { caseId }) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) throw new Error("Not authorized");
    const rows = await ctx.db
      .query("matchingRuns")
      .withIndex("by_case", (q) => q.eq("caseId", caseId))
      .order("desc")
      .take(30);
    const hospitals = await ctx.db.query("hospitals").collect();
    const names = new Map(hospitals.map((h) => [h._id, h.name]));
    return rows.map((r) => ({
      id: r._id,
      run_at: new Date(r.runAt).toISOString(),
      run_by: r.runBy ?? null,
      radius_m: r.radiusM,
      routing_provider: r.routingProvider ?? null,
      candidates_count: r.candidatesCount,
      eligible_count: r.eligibleCount,
      recommended_hospital_id: r.recommendedHospitalId ?? null,
      recommended_hospital_name: r.recommendedHospitalId
        ? names.get(r.recommendedHospitalId) ?? null
        : null,
      result: r.result ?? null,
    }));
  },
});

export const preAlerts = query({
  args: { caseId: v.id("emergencyCases") },
  handler: async (ctx, { caseId }) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) throw new Error("Not authorized");
    const rows = await ctx.db
      .query("preAlerts")
      .withIndex("by_case", (q) => q.eq("caseId", caseId))
      .order("desc")
      .collect();
    const hospitals = await ctx.db.query("hospitals").collect();
    const names = new Map(hospitals.map((h) => [h._id, h.name]));
    return rows.map((p) => ({
      id: p._id,
      status: p.status,
      eta_at: iso(p.etaAt),
      previous_eta_at: iso(p.previousEtaAt),
      eta_updated_at: iso(p.etaUpdatedAt),
      created_at: new Date(p.createdAt).toISOString(),
      sent_at: iso(p.sentAt),
      acknowledged_at: iso(p.acknowledgedAt),
      accepted_at: iso(p.acceptedAt),
      preparing_at: iso(p.preparingAt),
      ready_at: iso(p.readyAt),
      rejected_at: iso(p.rejectedAt),
      rejection_reason: p.rejectionReason ?? null,
      required_facilities: p.requiredFacilities,
      required_specialists: p.requiredSpecialists,
      ambulance_call_sign: p.ambulanceCallSign ?? null,
      hospitals: { name: names.get(p.hospitalId) ?? "Hospital" },
    }));
  },
});

export const assignments = query({
  args: { caseId: v.id("emergencyCases") },
  handler: async (ctx, { caseId }) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) throw new Error("Not authorized");

    const [hospitalAssignments, ambulanceAssignments, handoffs, hospitals, ambulances] =
      await Promise.all([
        ctx.db
          .query("emergencyAssignments")
          .withIndex("by_case", (q) => q.eq("caseId", caseId))
          .order("desc")
          .collect(),
        ctx.db
          .query("ambulanceAssignments")
          .withIndex("by_case", (q) => q.eq("caseId", caseId))
          .order("desc")
          .collect(),
        ctx.db.query("clinicalHandoffs")
          .withIndex("by_case", q => q.eq("caseId", caseId)).collect(),
        ctx.db.query("hospitals").collect(),
        ctx.db.query("ambulances").collect(),
      ]);

    const currentCase = await ctx.db.get(caseId);
    const handoff = handoffs.find(h => h.hospitalId === currentCase?.destinationHospitalId) ?? null;
    const hospitalMap = new Map(hospitals.map((h) => [h._id, h]));
    const ambulanceMap = new Map(ambulances.map((a) => [a._id, a]));

    return {
      hospitalAssignments: hospitalAssignments.map((a) => ({
        id: a._id,
        hospital_id: a.hospitalId,
        status: a.status,
        rank: a.rank ?? null,
        eligibility: a.eligibility ?? null,
        eta_minutes: a.etaMinutes ?? null,
        approved_at: new Date(a.approvedAt).toISOString(),
        confirmed_at: iso(a.confirmedAt),
        rejected_at: iso(a.rejectedAt),
        rejection_reason: a.rejectionReason ?? null,
        hospitals: (() => {
          const h = hospitalMap.get(a.hospitalId);
          return h ? { name: h.name, short_name: h.shortName ?? null } : null;
        })(),
      })),
      ambulanceAssignments: ambulanceAssignments.map((a) => ({
        id: a._id,
        ambulance_id: a.ambulanceId,
        status: a.status,
        eta_to_scene_minutes: a.etaToSceneMinutes ?? null,
        created_at: new Date(a.createdAt).toISOString(),
        accepted_at: iso(a.acceptedAt),
        declined_at: iso(a.declinedAt),
        decline_reason: a.declineReason ?? null,
        ambulances: (() => {
          const amb = ambulanceMap.get(a.ambulanceId);
          return amb
            ? { call_sign: amb.callSign, vehicle_category: amb.vehicleCategory }
            : null;
        })(),
      })),
      handoff: handoff
        ? {
            ...handoff,
            arrived_at: iso(handoff.arrivedAt),
            handoff_at: iso(handoff.handoffAt),
            created_at: new Date(handoff.createdAt).toISOString(),
            updated_at: new Date(handoff.updatedAt).toISOString(),
          }
        : null,
    };
  },
});

export const availableAmbulances = query({
  args: {},
  handler: async (ctx) => {
    await requireDispatch(ctx);
    const rows = await ctx.db.query("ambulances").collect();
    return rows
      .filter((a) => a.isActive)
      .sort((a, b) => a.callSign.localeCompare(b.callSign))
      .map((a) => ({
        id: a._id,
        call_sign: a.callSign,
        vehicle_category: a.vehicleCategory,
        status: a.status,
        base_name: a.baseName ?? null,
        gps_status: a.gpsStatus,
        last_location_at: iso(a.lastLocationAt),
        lat: a.lastLat ?? a.baseLat ?? null,
        lon: a.lastLon ?? a.baseLon ?? null,
        equipment: a.equipment,
      }));
  },
});

export const vitals = query({
  args: { caseId: v.id("emergencyCases") },
  handler: async (ctx, { caseId }) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) throw new Error("Not authorized");
    const rows = await ctx.db
      .query("emergencyVitals")
      .withIndex("by_case", (q) => q.eq("caseId", caseId))
      .order("desc")
      .collect();
    return rows.map((v) => ({
      id: v._id,
      recorded_at: new Date(v.recordedAt).toISOString(),
      recorded_by: v.recordedBy ?? null,
      recorded_by_label: v.recordedByLabel ?? null,
      entered_by_qualified: v.enteredByQualified,
      heart_rate: v.heartRate ?? null,
      systolic_bp: v.systolicBp ?? null,
      diastolic_bp: v.diastolicBp ?? null,
      spo2: v.spo2 ?? null,
      respiratory_rate: v.respiratoryRate ?? null,
      temperature_c: v.temperatureC ?? null,
      gcs: v.gcs ?? null,
      blood_glucose_mgdl: v.bloodGlucoseMgdl ?? null,
      notes: v.notes ?? null,
    }));
  },
});

export const crewAssignment = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user || user.ambulanceIds.length === 0) return null;

    for (const ambulanceId of user.ambulanceIds) {
      const assignments = await ctx.db
        .query("ambulanceAssignments")
        .withIndex("by_ambulance", (q) => q.eq("ambulanceId", ambulanceId))
        .order("desc")
        .take(10);
      const assignment = assignments.find((a) =>
        ["pending_acceptance", "accepted"].includes(a.status),
      );
      if (!assignment) continue;

      const c = await ctx.db.get(assignment.caseId);
      if (!c) continue;
      const ambulance = await ctx.db.get(assignment.ambulanceId);
      const transferFrom = c.transferFromHospitalId ? await ctx.db.get(c.transferFromHospitalId) : null;
      const destination = c.destinationHospitalId
        ? await ctx.db.get(c.destinationHospitalId)
        : null;
      const preAlerts = await ctx.db
        .query("preAlerts")
        .withIndex("by_case", (q) => q.eq("caseId", c._id))
        .order("desc")
        .take(1);

      return {
        assignment: {
          id: assignment._id,
          status: assignment.status,
          etaToScene: assignment.etaToSceneMinutes ?? null,
          callSign: ambulance?.callSign ?? null,
        },
        case: {
          id: c._id,
          caseNumber: c.caseNumber,
          category: c.category,
          acuity: c.acuity,
          status: c.status,
          transferPending: c.transferPending ?? false,
          transferFrom: transferFrom ? { name: transferFrom.name, lat: transferFrom.lat, lon: transferFrom.lon } : null,
          address: c.incidentAddress ?? null,
          landmark: c.incidentLandmark ?? null,
          locality: c.locality ?? null,
          wardCode: c.wardCode ?? null,
          description: c.description ?? null,
          symptoms: c.reportedSymptoms,
          etaAt: iso(c.currentEtaAt),
          sceneEtaAt: iso(c.sceneEtaAt),
          lat: c.lat,
          lon: c.lon,
        },
        destination: destination
          ? {
              id: destination._id,
              name: destination.name,
              address: destination.address ?? null,
              phone: destination.phone ?? null,
              lat: destination.lat,
              lon: destination.lon,
            }
          : null,
        preAlert: preAlerts[0]
          ? {
              id: preAlerts[0]._id,
              status: preAlerts[0].status,
              eta_at: iso(preAlerts[0].etaAt),
            }
          : null,
      };
    }
    return null;
  },
});

export const destinationName = query({
  args: { hospitalId: v.id("hospitals") },
  handler: async (ctx, { hospitalId }) => {
    const user = await requireUser(ctx);
    if (!user) return null;
    const h = await ctx.db.get(hospitalId);
    return h?.name ?? null;
  },
});

export const incomingForHospital = query({
  args: { hospitalId: v.optional(v.id("hospitals")) },
  handler: async (ctx, { hospitalId }) => {
    const user = await requireUser(ctx);
    if (!hospitalId) return [];
    if (
      !user.hospitalIds.includes(hospitalId) &&
      !user.roles.includes("super_admin") &&
      !user.roles.includes("dispatcher")
    ) {
      throw new Error("Not authorized");
    }
    const rows = await ctx.db
      .query("hospitalIncomingCases")
      .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
      .collect();
    return rows.map((r) => ({
      ...r,
      etaAt: iso(r.etaAt),
      createdAt: new Date(r.createdAt).toISOString(),
      updatedAt: new Date(r.updatedAt).toISOString(),
    }));
  },
});
