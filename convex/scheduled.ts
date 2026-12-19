import { internalMutation } from "./_generated/server";
import { generalReadinessInputs, hospitalReadiness } from "./lib/readiness";
import { flagHospitalReassessment, monitoredStatus } from "./lib/reassessment";

/** Expires pre-alerts whose ETA has passed or that are older than 12 hours. */
export const expirePreAlerts = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const alerts = await ctx.db.query("preAlerts").collect();
    const openStatuses = ["SENT", "DELIVERED", "ACKNOWLEDGED", "ACCEPTED", "PREPARING", "READY"];
    let expired = 0;
    for (const p of alerts) {
      if (!openStatuses.includes(p.status)) continue;
      const etaPassed = p.etaAt !== undefined && p.etaAt + 30 * 60_000 < now;
      const stale = p.createdAt + 12 * 3600_000 < now;
      if (!etaPassed && !stale) continue;
      await ctx.db.patch(p._id, {
        status: "EXPIRED",
        expiredAt: now,
        updatedAt: now,
      });
      await ctx.db.insert("preAlertEvents", {
        preAlertId: p._id,
        fromStatus: p.status,
        toStatus: "EXPIRED",
        actorLabel: "System (scheduled)",
        note: etaPassed ? "ETA passed" : "Pre-alert expired after 12 hours",
        payload: { reason: etaPassed ? "eta_passed" : "stale" },
        createdAt: now,
      });
      await ctx.db.insert("emergencyCaseEvents", {
        caseId: p.caseId,
        eventType: "pre_alert_expired",
        actorLabel: "System (scheduled)",
        payload: { pre_alert_id: p._id, previous_status: p.status },
        createdAt: now,
      });
      expired++;
    }
    return { expired };
  },
});

/** Captures one readiness snapshot per active hospital. */
export const captureReadinessSnapshots = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const hospitals = await ctx.db.query("hospitals").collect();
    const inputs = await generalReadinessInputs(ctx);
    let captured = 0;
    for (const h of hospitals.filter((x) => x.isActive)) {
      const r = await hospitalReadiness(
        ctx,
        h._id,
        inputs.requirements,
        inputs.kinds,
      );
      const icu = r.items.find((i) => i.key === "icu_bed");
      const specialists = r.items.filter((i) => i.kind === "specialist");
      await ctx.db.insert("hospitalReadinessSnapshots", {
        hospitalId: h._id,
        capturedAt: now,
        overallLevel: r.level,
        icuAvailable: icu?.available ?? undefined,
        icuTotal: icu?.total ?? undefined,
        specialistsAvailable: specialists.filter((s) => s.verdict === "met").length,
        summary: {
          level: r.level,
          confidence: r.confidence,
          essential_failures: r.essential_failures,
          essential_unknown: r.essential_unknown,
          desirable_failures: r.desirable_failures,
          items: r.items.map((i) => ({
            key: i.key,
            verdict: i.verdict,
            available: i.available,
            total: i.total,
          })),
        },
        reason: "scheduled_capture",
        provenance: "unknown",
      });
      captured++;
    }
    return { captured };
  },
});

/** Deletes family access tokens that expired or were revoked more than 7 days ago. */
export const cleanupExpiredFamilyTokens = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const cutoff = now - 7 * 24 * 3600_000;
    const tokens = await ctx.db.query("familyAccessTokens").collect();
    let deleted = 0;
    for (const t of tokens) {
      const expiredLongAgo = t.expiresAt < cutoff;
      const revokedLongAgo = t.revokedAt !== undefined && t.revokedAt < cutoff;
      if (!expiredLongAgo && !revokedLongAgo) continue;
      await ctx.db.delete(t._id);
      deleted++;
    }
    return { deleted };
  },
});

/** Recheck freshness as well as changes made through the hospital workspace. */
export const checkDestinationReadiness = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cases = await ctx.db.query("emergencyCases").collect();
    const hospitals = new Set(cases.filter(c => monitoredStatus(c.status) && c.destinationHospitalId)
      .map(c => c.destinationHospitalId!));
    let flagged = 0;
    for (const hospitalId of hospitals) flagged += await flagHospitalReassessment(ctx, hospitalId);
    return { flagged };
  },
});
