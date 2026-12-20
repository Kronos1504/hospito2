import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { actorLabel, canViewCase, requireUser } from "./lib/authz";
import { catalogKinds, hospitalReadiness } from "./lib/readiness";
import { haversineM } from "./lib/geo";
import type { Id } from "./_generated/dataModel";

export const candidates = query({
  args: {
    caseId: v.id("emergencyCases"),
    radiusM: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { caseId, radiusM = 12000, limit = 12 }) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) {
      throw new Error("Not authorized for this case");
    }
    const c = await ctx.db.get(caseId);
    if (!c) throw new Error("Case not found");

    const [requirements, hospitals, kinds, hazards] = await Promise.all([
      ctx.db
        .query("emergencyRequirements")
        .withIndex("by_case", (q) => q.eq("caseId", caseId))
        .collect(),
      ctx.db.query("hospitals").collect(),
      catalogKinds(ctx),
      ctx.db
        .query("roadHazards")
        .withIndex("by_status", (q) => q.eq("status", "active"))
        .collect(),
    ]);

    const transferOriginId = c.arrivedHospitalAt !== undefined
      ? c.destinationHospitalId : c.transferFromHospitalId;
    const transferOrigin = transferOriginId ? await ctx.db.get(transferOriginId) : null;
    const origin = transferOrigin
      ? { lat: transferOrigin.lat, lon: transferOrigin.lon }
      : { lat: c.lat, lon: c.lon };

    const reqs = requirements.map((r) => ({
      key: r.capabilityKey,
      level: r.requirementLevel,
      min: r.minQuantity,
    }));

    const near = hospitals
      .filter((h) => h.isActive)
      .map((h) => ({
        h,
        distanceM: haversineM(
          origin,
          { lat: h.lat, lon: h.lon },
        ),
      }))
      .filter((x) => x.distanceM <= radiusM)
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, limit);

    const rows = [];
    for (const { h, distanceM } of near) {
      const readiness = await hospitalReadiness(ctx, h._id, reqs, kinds);
      const eligible =
        readiness.level === "ready" || readiness.level === "limited";
      rows.push({
        hospital_id: h._id,
        name: h.name,
        short_name: h.shortName ?? null,
        ward_code: h.wardCode ?? null,
        locality: h.locality ?? null,
        hospital_type: h.hospitalType,
        lat: h.lat,
        lon: h.lon,
        straight_line_m: Math.round(distanceM),
        receiving_status: h.receivingStatus,
        data_feed_type: h.dataFeedType,
        verification_status: h.verificationStatus,
        readiness,
        eligible,
        eligibility: eligible
          ? "eligible"
          : readiness.level === "unavailable"
            ? "ineligible"
            : "requires_confirmation",
      });
    }

    const now = Date.now();
    return {
      case_id: caseId,
      category: c.category,
      origin,
      requirements: reqs,
      radius_m: radiusM,
      candidates: rows,
      hazards: hazards
        .filter((h) => h.validUntil === undefined || h.validUntil > now)
        .map((h) => ({
          id: h._id,
          hazard_type: h.hazardType,
          severity: h.severity,
          title: h.title,
          lat: h.lat,
          lon: h.lon,
          affected_radius_m: h.affectedRadiusM,
        })),
    };
  },
});

/**
 * Records one matching run and, when a hospital is recommended, the current
 * route snapshot for that leg. Duplicate runs within 30 seconds with the same
 * result are collapsed so page refreshes do not flood the history.
 */
export const recordMatchingRun = mutation({
  args: {
    caseId: v.id("emergencyCases"),
    radiusM: v.number(),
    config: v.any(),
    routingProvider: v.optional(v.string()),
    candidatesCount: v.number(),
    eligibleCount: v.number(),
    recommendedHospitalId: v.optional(v.id("hospitals")),
    result: v.any(),
    route: v.optional(
      v.object({
        distanceM: v.optional(v.number()),
        durationS: v.optional(v.number()),
        etaAt: v.optional(v.number()),
        trafficAware: v.boolean(),
        confidence: v.string(),
        hazardsConsidered: v.any(),
        alternatives: v.any(),
      }),
    ),
  },
  handler: async (
    ctx,
    {
      caseId,
      radiusM,
      config,
      routingProvider,
      candidatesCount,
      eligibleCount,
      recommendedHospitalId,
      result,
      route,
    },
  ) => {
    const user = await requireUser(ctx);
    if (!(await canViewCase(ctx, user, caseId))) {
      throw new Error("Not authorized for this case");
    }
    const now = Date.now();
    const last = await ctx.db
      .query("matchingRuns")
      .withIndex("by_case", (q) => q.eq("caseId", caseId))
      .order("desc")
      .take(1);
    const prevRun = last[0];
    if (
      prevRun &&
      now - prevRun.runAt < 30_000 &&
      prevRun.recommendedHospitalId === recommendedHospitalId &&
      prevRun.candidatesCount === candidatesCount &&
      prevRun.eligibleCount === eligibleCount &&
      (prevRun.routingProvider ?? null) === (routingProvider ?? null)
    ) {
      return {
        matching_run_id: prevRun._id as string,
        deduped: true,
        route_snapshot_id: null as string | null,
      };
    }

    const runId = await ctx.db.insert("matchingRuns", {
      caseId,
      runBy: user.userId,
      runAt: now,
      radiusM,
      config,
      routingProvider,
      candidatesCount,
      eligibleCount,
      recommendedHospitalId,
      result,
    });

    let snapshotId: Id<"routeSnapshots"> | null = null;
    let deltaMinutes: number | null = null;
    if (recommendedHospitalId && route) {
      const existing = await ctx.db
        .query("routeSnapshots")
        .withIndex("by_current", (q) =>
          q.eq("caseId", caseId).eq("leg", "to_hospital"),
        )
        .collect();
      const previous = existing.find((r) => r.isCurrent);
      for (const r of existing.filter((x) => x.isCurrent)) {
        await ctx.db.patch(r._id, { isCurrent: false });
      }
      let delta: number | undefined;
      if (previous?.etaAt !== undefined && route.etaAt !== undefined) {
        delta = Math.round((route.etaAt - previous.etaAt) / 60_000);
        deltaMinutes = delta;
      }
      snapshotId = await ctx.db.insert("routeSnapshots", {
        caseId,
        leg: "to_hospital",
        provider: routingProvider ?? "unknown",
        profile: "driving",
        distanceM: route.distanceM,
        durationS: route.durationS,
        etaAt: route.etaAt,
        alternatives: route.alternatives ?? [],
        hazardsConsidered: route.hazardsConsidered ?? [],
        trafficAware: route.trafficAware,
        confidence: route.confidence,
        isCurrent: true,
        source: routingProvider && [
          "osrm_public", "osrm_table", "valhalla_public", "valhalla_matrix",
          "tomtom", "tomtom_matrix", "mapbox", "mapbox_matrix", "mixed",
        ].includes(routingProvider) ? "real" : "unknown",
        computedAt: now,
        requestedBy: user.userId,
        note: `Matching run ${runId}`,
      });

      let threshold = 5;
      const setting = await ctx.db
        .query("platformSettings")
        .withIndex("by_key", (q) => q.eq("key", "eta.material_change_minutes"))
        .unique();
      if (setting && typeof setting.value === "number") threshold = setting.value;
      const changedHospital = previous ? false : false;
      if (
        previous &&
        (changedHospital ||
          (delta !== undefined && Math.abs(delta) >= threshold) ||
          JSON.stringify(previous.hazardsConsidered ?? []) !==
            JSON.stringify(route.hazardsConsidered ?? []))
      ) {
        await ctx.db.insert("routeChangeEvents", {
          caseId,
          leg: "to_hospital",
          previousRouteId: previous._id,
          newRouteId: snapshotId,
          reason: "matching_recompute",
          deltaMinutes: delta,
          requiresConfirmation: false,
          payload: {
            matching_run_id: runId,
            recommended_hospital_id: recommendedHospitalId,
            hazards_considered: route.hazardsConsidered ?? [],
          },
          createdAt: now,
        });
      }
    }

    await ctx.db.insert("emergencyCaseEvents", {
      caseId,
      eventType: "matching_run",
      actorId: user.userId,
      actorLabel: await actorLabel(ctx, user),
      payload: {
        matching_run_id: runId,
        candidates: candidatesCount,
        eligible: eligibleCount,
        recommended_hospital_id: recommendedHospitalId ?? null,
        routing_provider: routingProvider ?? null,
        route_snapshot_id: snapshotId,
        delta_minutes: deltaMinutes,
      },
      createdAt: now,
    });

    return {
      matching_run_id: runId as string,
      deduped: false,
      route_snapshot_id: snapshotId as string | null,
    };
  },
});
