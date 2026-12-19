import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { catalogKinds, hospitalReadiness } from "./readiness";

const MONITORED = new Set([
  "HOSPITAL_SELECTED", "AMBULANCE_ASSIGNED", "EN_ROUTE_TO_SCENE",
  "PATIENT_ONBOARD", "EN_ROUTE_TO_HOSPITAL", "BLOCKED",
]);

/** Flag a destination for human reassessment without silently redirecting a patient. */
export async function flagHospitalReassessment(ctx: MutationCtx, hospitalId: Id<"hospitals">) {
  const cases = await ctx.db.query("emergencyCases")
    .withIndex("by_destination", q => q.eq("destinationHospitalId", hospitalId)).collect();
  const active = cases.filter(c => MONITORED.has(c.status));
  if (!active.length) return 0;
  const kinds = await catalogKinds(ctx);
  let flagged = 0;
  for (const c of active) {
    const requirements = await ctx.db.query("emergencyRequirements")
      .withIndex("by_case", q => q.eq("caseId", c._id)).collect();
    const readiness = await hospitalReadiness(ctx, hospitalId, requirements.map(r => ({
      key: r.capabilityKey, level: r.requirementLevel, min: r.minQuantity,
    })), kinds);
    if (readiness.level === "ready" || readiness.level === "limited") continue;
    const reason = `Destination readiness ${readiness.level}. Re-evaluate alternatives and confirm with the dispatcher.`;
    if (c.reviewReason?.includes(reason)) continue;
    await ctx.db.patch(c._id, { reviewReason: reason, updatedAt: Date.now() });
    await ctx.db.insert("emergencyCaseEvents", {
      caseId: c._id, eventType: "destination_reassessment_required",
      actorLabel: "System", payload: { hospital_id: hospitalId, readiness: readiness.level,
        essential_failures: readiness.essential_failures, essential_unknown: readiness.essential_unknown },
      createdAt: Date.now(),
    });
    flagged++;
  }
  return flagged;
}

export const monitoredStatus = (status: string) => MONITORED.has(status);
