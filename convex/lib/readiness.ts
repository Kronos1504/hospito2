import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

type Ctx = QueryCtx | MutationCtx;

export type Requirement = { key: string; level?: string; min?: number };

export type ReadinessItem = {
  key: string;
  level: string;
  min: number;
  kind: string;
  verdict: "met" | "not_met" | "unknown" | "stale";
  reason: string | null;
  provenance: string;
  verified: boolean;
  reported_at: string | null;
  available: number | null;
  total: number | null;
};

export type Readiness = {
  hospital_id: string;
  level: "ready" | "limited" | "unavailable" | "unknown" | "stale";
  confidence: string;
  receiving_status: string;
  receiving_fresh: boolean;
  last_reported_at: string | null;
  freshness_threshold_minutes: number;
  essential_failures: number;
  essential_unknown: number;
  desirable_failures: number;
  items: ReadinessItem[];
};

const iso = (ms: number | undefined | null) =>
  ms === undefined || ms === null ? null : new Date(ms).toISOString();

export async function catalogKinds(ctx: Ctx): Promise<Map<string, string>> {
  const rows = await ctx.db.query("capabilityCatalog").collect();
  return new Map(rows.map((r) => [r.key, r.kind]));
}

/**
 * General readiness baseline: the active requirements in the general_critical
 * template. Network-wide readiness screens use this instead of an empty list.
 */
export async function generalReadinessInputs(ctx: Ctx): Promise<{
  requirements: Requirement[];
  kinds: Map<string, string>;
}> {
  const [templates, kinds] = await Promise.all([
    ctx.db
      .query("requirementTemplates")
      .withIndex("by_category", (q) => q.eq("category", "general_critical"))
      .collect(),
    catalogKinds(ctx),
  ]);
  return {
    requirements: templates
      .filter((t) => t.validationStatus !== "retired")
      .map((t) => ({
        key: t.capabilityKey,
        level: t.requirementLevel,
        min: t.minQuantity,
      })),
    kinds,
  };
}

export async function hospitalReadiness(
  ctx: Ctx,
  hospitalId: Id<"hospitals">,
  requirements: Requirement[],
  kinds?: Map<string, string>,
): Promise<Readiness> {
  const h: Doc<"hospitals"> | null = await ctx.db.get(hospitalId);
  if (!h) {
    return {
      hospital_id: hospitalId,
      level: "unknown",
      confidence: "unknown",
      receiving_status: "unknown",
      receiving_fresh: false,
      last_reported_at: null,
      freshness_threshold_minutes: 30,
      essential_failures: 0,
      essential_unknown: 0,
      desirable_failures: 0,
      items: [],
    };
  }

  const kindMap = kinds ?? (await catalogKinds(ctx));
  const now = Date.now();
  const threshold = h.freshnessThresholdMinutes;
  const receivingFresh =
    h.receivingStatusUpdatedAt !== undefined &&
    h.receivingStatusUpdatedAt > now - threshold * 60_000;

  const items: ReadinessItem[] = [];
  let essentialFailures = 0;
  let essentialUnknown = 0;
  let desirableFailures = 0;
  let anyKnown = false;
  let simulated = false;
  let oldest: number | null = null;

  for (const req of requirements) {
    const key = req.key;
    const level = req.level ?? "essential";
    const min = req.min ?? 1;
    const kind = kindMap.get(key) ?? "facility";

    let status: string | null = null;
    let provenance: string = "unknown";
    let verified = false;
    let reportedAt: number | null = null;
    let available: number | null = null;
    let total: number | null = null;
    let verdict: ReadinessItem["verdict"] = "unknown";
    let reason: string | null = null;

    if (kind === "bed") {
      const row = await ctx.db
        .query("hospitalResources")
        .withIndex("by_hospital_key", (q) =>
          q.eq("hospitalId", hospitalId).eq("resourceKey", key),
        )
        .unique();
      if (row) {
        available = row.availableCount ?? null;
        total = row.totalCount ?? null;
        provenance = row.provenance;
        verified = row.verified;
        reportedAt = row.reportedAt ?? null;
      }
      if (available === null) {
        verdict = "unknown";
        reason = "No live count reported";
      } else if (available >= min) {
        verdict = "met";
        reason = `${available} of ${total ?? available} available`;
      } else {
        verdict = "not_met";
        reason = `Only ${available} available, ${min} required`;
      }
    } else if (kind === "specialist") {
      const row = await ctx.db
        .query("hospitalSpecialists")
        .withIndex("by_hospital_key", (q) =>
          q.eq("hospitalId", hospitalId).eq("specialtyKey", key),
        )
        .unique();
      if (row) {
        status = row.status;
        provenance = row.provenance;
        verified = row.verified;
        reportedAt = row.reportedAt ?? null;
      }
      if (!status || status === "unknown") {
        verdict = "unknown";
        reason = "Specialist cover not reported";
      } else if (status === "available" || status === "on_call") {
        verdict = "met";
        reason = status === "on_call" ? "On call" : "On duty";
      } else {
        verdict = "not_met";
        reason = "Not available";
      }
    } else if (kind === "equipment") {
      const row = await ctx.db
        .query("hospitalEquipment")
        .withIndex("by_hospital_key", (q) =>
          q.eq("hospitalId", hospitalId).eq("equipmentKey", key),
        )
        .unique();
      if (row) {
        status = row.status;
        provenance = row.provenance;
        verified = row.verified;
        reportedAt = row.reportedAt ?? null;
        available = row.availableCount ?? null;
      }
      if (!status || status === "unknown") {
        verdict = "unknown";
        reason = "Equipment status not reported";
      } else if (
        (status === "operational" || status === "limited") &&
        (available ?? 1) >= min
      ) {
        verdict = "met";
        reason = status === "limited" ? "Limited availability" : "Operational";
      } else {
        verdict = "not_met";
        reason = "Not operational";
      }
    } else {
      const row = await ctx.db
        .query("hospitalCapabilities")
        .withIndex("by_hospital_key", (q) =>
          q.eq("hospitalId", hospitalId).eq("capabilityKey", key),
        )
        .unique();
      if (row) {
        status = row.status;
        provenance = row.provenance;
        verified = row.verified;
        reportedAt = row.reportedAt ?? null;
      }
      if (!status || status === "unknown") {
        verdict = "unknown";
        reason = "Capability not reported";
      } else if (status === "available" || status === "limited") {
        verdict = "met";
        reason = status === "limited" ? "Limited" : "Available";
      } else {
        verdict = "not_met";
        reason = "Unavailable";
      }
    }

    if (reportedAt !== null) {
      const ageMin = (now - reportedAt) / 60_000;
      if (ageMin > threshold) {
        verdict = "stale";
        reason = `Last reported ${Math.round(ageMin)} min ago`;
      }
      oldest = oldest === null ? reportedAt : Math.min(oldest, reportedAt);
    }

    if (provenance === "simulated") simulated = true;
    if (verdict === "met" || verdict === "not_met" || verdict === "stale") {
      anyKnown = true;
    }

    if (verdict === "not_met") {
      if (level === "essential") essentialFailures++;
      else desirableFailures++;
    } else if (verdict === "unknown" || verdict === "stale") {
      if (level === "essential") essentialUnknown++;
    }

    items.push({
      key,
      level,
      min,
      kind,
      verdict,
      reason,
      provenance,
      verified,
      reported_at: iso(reportedAt),
      available,
      total,
    });
  }

  if (h.receivingStatus === "diverting" || h.receivingStatus === "closed") {
    essentialFailures++;
  } else if (h.receivingStatus === "unknown" || !receivingFresh) {
    essentialUnknown++;
  }

  let overall: Readiness["level"];
  if (!h.isActive) overall = "unavailable";
  else if (essentialFailures > 0) overall = "unavailable";
  else if (essentialUnknown > 0) overall = anyKnown ? "stale" : "unknown";
  else if (desirableFailures > 0) overall = "limited";
  else if (requirements.length === 0) {
    overall =
      h.receivingStatus === "accepting" && receivingFresh ? "ready" : "unknown";
  } else overall = "ready";

  let confidence: string;
  if (!anyKnown) confidence = "unknown";
  else if (simulated) confidence = "simulated";
  else if (essentialUnknown > 0) confidence = "partial";
  else if (h.verificationStatus === "verified") confidence = "verified";
  else confidence = "reported";

  return {
    hospital_id: hospitalId,
    level: overall,
    confidence,
    receiving_status: h.receivingStatus,
    receiving_fresh: receivingFresh,
    last_reported_at: iso(oldest),
    freshness_threshold_minutes: threshold,
    essential_failures: essentialFailures,
    essential_unknown: essentialUnknown,
    desirable_failures: desirableFailures,
    items,
  };
}
