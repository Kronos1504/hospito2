import { query } from "./_generated/server";
import { currentUser, isDispatch, requireUser } from "./lib/authz";

const iso = (ms: number | undefined | null) =>
  ms === undefined || ms === null ? null : new Date(ms).toISOString();

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const dispatch = isDispatch(user);
    const isCrew = user.isActive && user.roles.includes("ambulance_crew");
    if (!dispatch && !isCrew) throw new Error("Not authorized");
    const [vehicles, crews, cases, orgs, hospitals] = await Promise.all([
      ctx.db.query("ambulances").collect(),
      ctx.db.query("ambulanceCrews").collect(),
      ctx.db.query("emergencyCases").collect(),
      ctx.db.query("organizations").collect(),
      ctx.db.query("hospitals").collect(),
    ]);

    const orgName = new Map(orgs.map((o) => [o._id, o.name]));
    const hospitalName = new Map(hospitals.map((h) => [h._id, h.name]));
    const casesById = new Map(cases.map((c) => [c._id, c]));

    return vehicles
      .filter((v) => v.isActive && (dispatch || user.ambulanceIds.includes(v._id)))
      .sort((a, b) => a.callSign.localeCompare(b.callSign))
      .map((v) => {
        const activeCase = v.currentCaseId ? casesById.get(v.currentCaseId) : null;
        return {
          id: v._id,
          callSign: v.callSign,
          registration: v.registration ?? null,
          category: v.vehicleCategory,
          status: v.status,
          statusNote: v.statusNote ?? null,
          baseName: v.baseName ?? null,
          gpsStatus: v.gpsStatus,
          lastLocationAt: iso(v.lastLocationAt),
          lastLocationSource: v.lastLocationSource ?? null,
          accuracy: v.lastLocationAccuracyM ?? null,
          lat: v.lastLat ?? null,
          lon: v.lastLon ?? null,
          operator: v.operatorId ? orgName.get(v.operatorId) ?? null : null,
          crew: crews
            .filter((c) => c.ambulanceId === v._id && c.isActive)
            .map((c) => ({
              name: c.memberName,
              role: c.crewRole,
              phone: c.phone ?? null,
            })),
          currentCaseId: v.currentCaseId ?? null,
          currentCaseNumber: activeCase?.caseNumber ?? null,
          destination: activeCase?.destinationHospitalId
            ? hospitalName.get(activeCase.destinationHospitalId) ?? null
            : null,
          equipment: v.equipment,
        };
      });
  },
});

export const preAlerts = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) throw new Error("Not authenticated");
    if (!isDispatch(user) && !user.roles.some((r) => r.startsWith("hospital"))) {
      throw new Error("Not authorized");
    }

    const rows = await ctx.db.query("preAlerts").collect();
    const scoped = isDispatch(user)
      ? rows
      : rows.filter((p) => user.hospitalIds.includes(p.hospitalId));

    const [hospitals, cases] = await Promise.all([
      ctx.db.query("hospitals").collect(),
      ctx.db.query("emergencyCases").collect(),
    ]);
    const hospitalName = new Map(hospitals.map((h) => [h._id, h.name]));
    const caseById = new Map(cases.map((c) => [c._id, c]));

    return scoped
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 80)
      .map((p) => {
        const c = caseById.get(p.caseId);
        return {
          id: p._id,
          caseId: p.caseId,
          caseNumber: c?.caseNumber ?? "—",
          category: c?.category ?? "unknown",
          acuity: c?.acuity ?? "unknown",
          status: p.status,
          hospitalId: p.hospitalId,
          hospitalName: hospitalName.get(p.hospitalId) ?? "—",
          etaAt: iso(p.etaAt),
          previousEtaAt: iso(p.previousEtaAt),
          etaUpdatedAt: iso(p.etaUpdatedAt),
          createdAt: new Date(p.createdAt).toISOString(),
          acknowledgedAt: iso(p.acknowledgedAt),
          acceptedAt: iso(p.acceptedAt),
          preparingAt: iso(p.preparingAt),
          readyAt: iso(p.readyAt),
          rejectedAt: iso(p.rejectedAt),
          rejectionReason: p.rejectionReason ?? null,
          requiredFacilities: p.requiredFacilities,
          requiredSpecialists: p.requiredSpecialists,
          ambulanceCallSign: p.ambulanceCallSign ?? null,
          clinicalSummary: p.clinicalSummary ?? null,
          caseStatus: c?.status ?? "—",
        };
      });
  },
});
