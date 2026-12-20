import "server-only";
import { connection } from "next/server";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { serverMutation, serverQuery } from "@/lib/convex/server";
import { route, haversineKm, estimateMinutes } from "@/lib/routing";
import { matrix } from "@/lib/matrix";
import { getLiveIncidentFeed } from "@/lib/traffic";
import { evaluateRouteHazards, isValidRouteGeometry, type HazardCircle } from "@/lib/route-hazards";
import { getEtaConditions, conditionMultiplier, type EtaConditions } from "@/lib/conditions";

/**
 * Hospital matching.
 *
 * Hard eligibility is decided by the database (`hospital_readiness`), which
 * compares each hospital against the case's confirmed requirements and never
 * treats UNKNOWN as available. This module adds the routing layer and the
 * transparent ranking, and records why each candidate landed where it did.
 */

export type ReadinessItem = {
  key: string;
  level: "essential" | "desirable";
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

export type Candidate = {
  hospital_id: string;
  name: string;
  short_name: string | null;
  ward_code: string | null;
  locality: string | null;
  hospital_type: string;
  lat: number;
  lon: number;
  straight_line_m: number;
  receiving_status: string;
  data_feed_type: string;
  verification_status: string;
  readiness: Readiness;
  eligible: boolean;
  eligibility: "eligible" | "ineligible" | "requires_confirmation";
  // enriched by this module
  eta_minutes: number | null;
  distance_km: number | null;
  route_available: boolean;
  route_blocked?: boolean;
  route_geometry?: [number, number][];
  hazard_delay_minutes: number;
  hazards_considered: Array<{ id: string; title: string; severity: string; delay_minutes: number }>;
  condition_delay_minutes: number;
  conditions_applied: string[];
  rank: number | null;
  score: number | null;
  rank_reason: string;
};

export type MatchResult = {
  caseId: string;
  category: string;
  requirements: Array<{ key: string; level: string; min: number }>;
  radiusM: number;
  candidates: Candidate[];
  recommended: Candidate | null;
  routing: {
    provider: string;
    trafficAware: boolean;
    degraded: boolean;
    error?: string;
    conditions?: EtaConditions;
    incidentFeed?: "available" | "not_configured" | "unavailable";
  };
  computedAt: string;
  matchingRunId: string | null;
};

/**
 * Ranking model â€” deliberately simple and explainable.
 *
 * 1. Hard filter: anything not eligible is excluded from ranking (but still
 *    returned, so the dispatcher can see why the nearest hospital lost).
 * 2. Among eligible candidates, score = ETA (dominant) + data-quality penalty.
 *    A hospital whose essential data is stale/partial is pushed down, because
 *    acting on uncertain data is a risk, not a tie-breaker.
 * 3. Nothing here uses a learned model. Every point of the score is traceable.
 */
function scoreCandidate(c: Candidate): { score: number; reason: string } {
  const eta = c.eta_minutes ?? null;
  if (eta === null) {
    return { score: Number.POSITIVE_INFINITY, reason: "No route estimate available" };
  }
  // Minutes are the primary cost.
  let score = eta;
  const notes: string[] = [`ETA ${eta} min`];
  if (c.hazard_delay_minutes > 0) {
    const titles = c.hazards_considered.map((h) => h.title).join(", ");
    notes.push(`ETA includes +${c.hazard_delay_minutes} min hazard delay (${titles})`);
  }
  if (c.condition_delay_minutes > 0) {
    notes.push(
      `ETA includes +${c.condition_delay_minutes} min peak/weather estimate (${c.conditions_applied.join(", ")})`,
    );
  }

  // Data-quality penalty: prefer confirmed, fresh, verified information.
  if (c.readiness.confidence === "simulated") {
    score += 3;
    notes.push("+3 simulated capacity data");
  }
  if (c.readiness.level === "limited") {
    score += 2;
    notes.push("+2 limited on a desirable capability");
  }
  if (c.readiness.essential_unknown > 0) {
    score += 8;
    notes.push(`+8 ${c.readiness.essential_unknown} essential item(s) unconfirmed`);
  }
  if (!c.route_available) {
    score += 15;
    notes.push("+15 route estimate unavailable");
  }
  if (c.verification_status !== "verified") {
    score += 1;
    notes.push("+1 hospital record unverified");
  }

  return { score, reason: notes.join(" Â· ") };
}

export async function matchHospitals(
  caseId: string,
  opts: { radiusM?: number; limit?: number; withGeometry?: boolean } = {},
): Promise<MatchResult> {
  // Request-time work: routing and the clock must not be evaluated at prerender.
  await connection();

  const result = await serverQuery(api.matching.candidates, {
    caseId: caseId as Id<"emergencyCases">,
    radiusM: opts.radiusM ?? 12000,
    limit: opts.limit ?? 12,
  });
  const raw = result as unknown as {
    case_id: string;
    category: string;
    origin: { lat: number; lon: number };
    requirements: Array<{ key: string; level: string; min: number }>;
    radius_m: number;
    candidates: Candidate[];
    hazards?: HazardCircle[];
  };

  const origin = raw.origin;
  const incidents = await getLiveIncidentFeed();
  const hazards = [...(raw.hazards ?? []), ...incidents.closures];

  let routingDegraded = false;
  let routingError: string | undefined;
  let provider = "osrm_public";
  let trafficAware = false;
  const providers = new Set<string>();
  const trafficFlags: boolean[] = [];

  // One matrix call gives ETAs for every candidate (live traffic when TomTom
  // or Mapbox is configured, otherwise road network); route calls remain the
  // fallback for cells the matrix could not process.
  const matrixResult = hazards.length ? null : await matrix(
    [origin],
    raw.candidates.map((c) => ({ lat: c.lat, lon: c.lon })),
  );
  const cells = matrixResult?.cells[0] ?? null;
  const conditions = await getEtaConditions(false);
  const multiplier = conditionMultiplier(conditions);
  const conditionLabels = conditions.applied
    ? [
        conditions.peak.factor > 0
          ? `${conditions.peak.label} +${Math.round(conditions.peak.factor * 100)}%`
          : null,
        conditions.weather.factor > 0
          ? `${conditions.weather.label} +${Math.round(conditions.weather.factor * 100)}%`
          : null,
      ].filter((s): s is string => Boolean(s))
    : [];

  const enriched: Candidate[] = [];
  // Bound concurrent routing calls while keeping the candidate order stable.
  for (let start = 0; start < raw.candidates.length; start += 4) {
    const batch = await Promise.all(raw.candidates.slice(start, start + 4).map(async (c, offset): Promise<Candidate> => {
      const i = start + offset;
      const cell = cells?.[i] ?? null;
      let routeAvailable = false;
      let km = haversineKm(origin, { lat: c.lat, lon: c.lon });
      let eta = estimateMinutes(km);
      let geometry: [number, number][] | undefined;
      let impacts: ReturnType<typeof evaluateRouteHazards>["impacts"] = [];
      let blocked = false;
      let candidateTrafficAware = false;

      // Matrix summaries have no geometry. Request alternatives when hazards
      // exist so an impassable circle cannot be bypassed by an ETA penalty.
      if (cell && matrixResult && hazards.length === 0) {
        providers.add(matrixResult.provider);
        candidateTrafficAware = matrixResult.trafficAware;
        routeAvailable = true;
        km = cell.distanceM / 1000;
        eta = Math.max(1, Math.round(cell.durationS / 60));
      } else {
        const r = await route(origin, { lat: c.lat, lon: c.lon }, { alternatives: 3, timeoutMs: 5000 });
        providers.add(r.provider);
        candidateTrafficAware = r.trafficAware && !r.degraded;

        if (r.degraded) {
          routingDegraded = true;
          routingError = r.error;
        }
        const safe = r.alternatives
          .map(a => ({ route: a, hazards: evaluateRouteHazards(a.geometry, hazards) }))
          .filter(a => !a.hazards.blocked && isValidRouteGeometry(a.route.geometry))
          .sort((a, b) => {
            const cost = (x: typeof a) => x.route.durationS / 60 + x.hazards.impacts.reduce((sum, h) => sum + h.delay_minutes, 0);
            return cost(a) - cost(b);
          })[0];
        blocked = !safe && hazards.some(h => h.severity === "impassable");
        if (safe) {
          routeAvailable = true;
          geometry = safe.route.geometry;
          impacts = safe.hazards.impacts;
          km = safe.route.distanceM / 1000;
          eta = Math.max(1, Math.round(safe.route.durationS / 60));
        }
      }

      let conditionDelay = 0;
      let appliedConditions: string[] = [];
      if (routeAvailable && !candidateTrafficAware && conditions.applied) {
        const adjusted = Math.max(1, Math.round(eta * multiplier));
        conditionDelay = Math.max(0, adjusted - eta);
        eta = adjusted;
        appliedConditions = conditionLabels;
      }
      if (routeAvailable) trafficFlags.push(candidateTrafficAware);
      const hazardsConsidered = impacts;
      const hazardDelay = impacts.reduce((sum, h) => sum + h.delay_minutes, 0);

      return {
        ...c,
        eta_minutes: routeAvailable ? Math.round(eta + hazardDelay) : null,
        distance_km: routeAvailable ? Math.round(km * 10) / 10 : null,
        route_available: routeAvailable,
        route_blocked: blocked,
        route_geometry: geometry,
        eligible: c.eligible && routeAvailable,
        eligibility: c.eligible && !routeAvailable ? "requires_confirmation" : c.eligibility,
        hazard_delay_minutes: hazardDelay,
        hazards_considered: hazardsConsidered,
        condition_delay_minutes: conditionDelay,
        conditions_applied: appliedConditions,
        rank: null,
        score: null,
        rank_reason: "",
      };
    }));
    enriched.push(...batch);
  }

  provider = providers.size > 1 ? "mixed" : [...providers][0] ?? "unavailable";
  trafficAware = trafficFlags.length > 0 && trafficFlags.every(Boolean);

  // Rank eligible candidates only.
  const scored = enriched
    .filter((c) => c.eligible)
    .map((c) => {
      const { score, reason } = scoreCandidate(c);
      return { c, score, reason };
    })
    .sort((a, b) => a.score - b.score);

  scored.forEach((s, i) => {
    s.c.rank = i + 1;
    s.c.score = Math.round(s.score * 10) / 10;
    s.c.rank_reason = s.reason;
  });

  // For a matrix-only winner, fetch geometry only when requested.
  // No hazard is present in the matrix-only path.
  if (opts.withGeometry && scored[0] && !scored[0].c.route_geometry) {
    const pick = scored[0].c;
    const r = await route(origin, { lat: pick.lat, lon: pick.lon }, { alternatives: 1, timeoutMs: 5000 });
    const best = r.alternatives[0];
    if (best) pick.route_geometry = best.geometry;
  }

  for (const c of enriched) {
    if (c.route_blocked) {
      c.rank_reason = "Excluded: no route verified clear of impassable hazards. Request manual verification.";
    } else if (!c.eligible) {
      c.rank_reason = !c.route_available
        ? "Excluded: route unavailable or clinical eligibility unconfirmed."
        : c.eligibility === "ineligible"
          ? "Excluded: an essential requirement is not met"
          : "Excluded: essential capacity could not be confirmed";
    }
  }

  // Stable presentation order: eligible by rank, then the rest by distance.
  enriched.sort((a, b) => {
    if (a.rank && b.rank) return a.rank - b.rank;
    if (a.rank) return -1;
    if (b.rank) return 1;
    return a.straight_line_m - b.straight_line_m;
  });

  const recommended = scored[0]?.c ?? null;
  let matchingRunId: string | null = null;
  try {
    const rec = recommended;
    const recRoute = rec
      ? {
          distanceM: rec.distance_km !== null ? Math.round(rec.distance_km * 1000) : undefined,
          durationS:
            rec.eta_minutes !== null ? Math.round(rec.eta_minutes * 60) : undefined,
          etaAt: rec.eta_minutes !== null ? Date.now() + rec.eta_minutes * 60_000 : undefined,
          trafficAware,
          confidence: rec.route_available ? "medium" : "low",
          hazardsConsidered: rec.hazards_considered,
          alternatives: [],
        }
      : undefined;
    const saved = await serverMutation(api.matching.recordMatchingRun, {
      caseId: caseId as Id<"emergencyCases">,
      radiusM: raw.radius_m,
      config: { radiusM: raw.radius_m, limit: opts.limit ?? 12 },
      routingProvider: provider,
      candidatesCount: enriched.length,
      eligibleCount: enriched.filter((c) => c.eligible).length,
      recommendedHospitalId: rec ? (rec.hospital_id as Id<"hospitals">) : undefined,
      result: {
        recommended_hospital_id: rec?.hospital_id ?? null,
        recommended_eta_minutes: rec?.eta_minutes ?? null,
        routing: { provider, trafficAware, degraded: routingDegraded },
        candidates: enriched.map((c) => ({
          hospital_id: c.hospital_id,
          name: c.name,
          eligible: c.eligible,
          rank: c.rank,
          score: c.score,
          eta_minutes: c.eta_minutes,
          distance_km: c.distance_km,
          hazard_delay_minutes: c.hazard_delay_minutes,
          hazards_considered: c.hazards_considered,
          condition_delay_minutes: c.condition_delay_minutes,
          conditions_applied: c.conditions_applied,
          rank_reason: c.rank_reason,
        })),
      },
      route: recRoute,
    });
    matchingRunId = saved.matching_run_id;
  } catch {
    matchingRunId = null;
  }

  return {
    caseId,
    category: raw.category,
    requirements: raw.requirements,
    radiusM: raw.radius_m,
    candidates: enriched,
    recommended,
    routing: {
      provider,
      trafficAware,
      degraded: routingDegraded,
      error: routingError,
      incidentFeed: incidents.state,
      conditions: { ...conditions, applied: enriched.some(c => c.conditions_applied.length > 0), trafficAware },
    },
    computedAt: new Date().toISOString(),
    matchingRunId,
  };
}
