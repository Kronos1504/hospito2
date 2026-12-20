import "server-only";
import { matrix, type MatrixCell } from "@/lib/matrix";
import { conditionMultiplier, getEtaConditions } from "@/lib/conditions";

/**
 * Road ETA from each available ambulance to the incident scene, from one
 * matrix call. Traffic-aware when TomTom or Mapbox is configured; otherwise
 * road-network durations get the same peak/weather allowance as matching.
 */

export type AmbulancePosition = { id: string; lat: number | null; lon: number | null };
export type SceneEta = { etaMinutes: number; distanceKm: number };
export type AmbulanceSceneEtas = {
  provider: string | null;
  trafficAware: boolean;
  conditionsApplied: string[];
  byId: Record<string, SceneEta>;
};

/** Road ETA for one matrix cell; non-traffic-aware durations get the conditions multiplier. */
export function sceneEta(
  cell: MatrixCell,
  trafficAware: boolean,
  multiplier: number,
): SceneEta | null {
  if (!cell) return null;
  const base = Math.max(1, Math.round(cell.durationS / 60));
  const etaMinutes = trafficAware ? base : Math.max(1, Math.round(base * multiplier));
  return { etaMinutes, distanceKm: Math.round(cell.distanceM / 100) / 10 };
}

export async function ambulanceSceneEtas(
  scene: { lat: number; lon: number },
  ambulances: AmbulancePosition[],
): Promise<AmbulanceSceneEtas> {
  const empty: AmbulanceSceneEtas = {
    provider: null,
    trafficAware: false,
    conditionsApplied: [],
    byId: {},
  };
  const located = ambulances.flatMap((a) =>
    a.lat !== null && a.lon !== null ? [{ id: a.id, lat: a.lat, lon: a.lon }] : [],
  );
  if (!located.length) return empty;

  const result = await matrix(
    located.map((a) => ({ lat: a.lat, lon: a.lon })),
    [{ lat: scene.lat, lon: scene.lon }],
  );
  if (!result) return empty;

  let multiplier = 1;
  let conditionsApplied: string[] = [];
  if (!result.trafficAware) {
    const conditions = await getEtaConditions(false);
    multiplier = conditionMultiplier(conditions);
    if (conditions.applied) {
      conditionsApplied = [
        conditions.peak.factor > 0
          ? `${conditions.peak.label} +${Math.round(conditions.peak.factor * 100)}%`
          : null,
        conditions.weather.factor > 0
          ? `${conditions.weather.label} +${Math.round(conditions.weather.factor * 100)}%`
          : null,
      ].filter((s): s is string => Boolean(s));
    }
  }

  const byId: Record<string, SceneEta> = {};
  located.forEach((ambulance, i) => {
    const eta = sceneEta(result.cells[i]?.[0] ?? null, result.trafficAware, multiplier);
    if (eta) byId[ambulance.id] = eta;
  });

  return {
    provider: result.provider,
    trafficAware: result.trafficAware,
    conditionsApplied,
    byId,
  };
}
