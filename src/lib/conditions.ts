import "server-only";
import { getPublicConfig, type CityConfig } from "@/lib/config";

/**
 * ETA conditions: peak-hour and weather adjustments.
 *
 * These are transparent, rule-based estimates, used ONLY when the route is
 * not already traffic-aware (no TomTom or Mapbox key configured). A
 * traffic-aware route already includes live traffic and weather effects, so
 * no factor is applied there.
 *
 * - Peak hour: fixed IST clock windows with a stated percentage increase.
 * - Weather: Open-Meteo current rainfall at the city centre (no API key).
 *   If Open-Meteo fails, the manual "monsoon mode" setting adds a stated
 *   monsoon allowance; otherwise no weather allowance is added.
 */

export type PeakWindow = { label: string; factor: number };

export type EtaConditions = {
  applied: boolean;
  trafficAware: boolean;
  peak: { label: string; factor: number; window: string };
  weather: {
    label: string;
    factor: number;
    source: string;
    rainfallMm: number | null;
    monsoonMode: boolean;
  };
  notes: string[];
};

function istParts(now: Date) {
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  const hour = ist.getUTCHours();
  return { hour, clock: `${String(hour).padStart(2, "0")}:${String(ist.getUTCMinutes()).padStart(2, "0")}` };
}

/** Peak-hour factor from the IST clock. Deterministic and explainable. */
export function peakFactor(now: Date = new Date()): { label: string; factor: number; window: string } {
  const { hour } = istParts(now);
  if (hour >= 8 && hour < 11) {
    return { label: "Morning peak", factor: 0.3, window: "08:00–11:00 IST" };
  }
  if (hour >= 17 && hour < 21) {
    return { label: "Evening peak", factor: 0.4, window: "17:00–21:00 IST" };
  }
  if ((hour >= 7 && hour < 8) || (hour >= 11 && hour < 17) || (hour >= 21 && hour < 23)) {
    return { label: "Daytime traffic", factor: 0.1, window: "07:00–23:00 IST" };
  }
  return { label: "Night (low traffic)", factor: 0, window: "23:00–07:00 IST" };
}

type WeatherResult =
  | { ok: true; rainfallMm: number }
  | { ok: false; error: string };

const weatherCache = new Map<string, { at: number; value: WeatherResult }>();
const WEATHER_TTL_MS = 10 * 60_000;

async function fetchRainfall(city: CityConfig): Promise<WeatherResult> {
  const key = `${city.centerLat},${city.centerLon}`;
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.at < WEATHER_TTL_MS) return hit.value;

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(city.centerLat));
  url.searchParams.set("longitude", String(city.centerLon));
  url.searchParams.set("current", "precipitation,rain");
  url.searchParams.set("timezone", "Asia/Kolkata");
  url.searchParams.set("forecast_days", "1");

  let value: WeatherResult;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Hospito/1.0 (emergency routing prototype)" },
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const json = (await res.json()) as {
      current?: { precipitation?: number; rain?: number };
    };
    const raw = json.current?.rain ?? json.current?.precipitation;
    if (typeof raw !== "number") throw new Error("Open-Meteo returned no rainfall value");
    const mm = raw;
    if (!Number.isFinite(mm)) throw new Error("Open-Meteo returned no rainfall value");
    value = { ok: true, rainfallMm: Math.max(0, Math.round(mm * 10) / 10) };
  } catch (err) {
    value = { ok: false, error: err instanceof Error ? err.message : "weather unavailable" };
  }
  weatherCache.set(key, { at: Date.now(), value });
  return value;
}

function rainAllowance(mm: number): { label: string; factor: number } {
  if (mm >= 7.5) return { label: "Heavy rain", factor: 0.5 };
  if (mm >= 2.5) return { label: "Moderate rain", factor: 0.3 };
  if (mm >= 0.5) return { label: "Light rain", factor: 0.15 };
  return { label: "No significant rain", factor: 0 };
}

/** Compute the ETA adjustment for the current time and weather. */
export async function getEtaConditions(
  trafficAware: boolean,
  now: Date = new Date(),
): Promise<EtaConditions> {
  const config = await getPublicConfig();
  const peak = peakFactor(now);
  const feed = await fetchRainfall(config.city);

  let weatherLabel: string;
  let weatherFactor: number;
  let rainfallMm: number | null = null;
  let source: string;

  if (feed.ok) {
    rainfallMm = feed.rainfallMm;
    const rain = rainAllowance(feed.rainfallMm);
    weatherLabel = rain.label;
    weatherFactor = rain.factor;
    source = "Open-Meteo current rainfall";
    if (config.monsoonMode && weatherFactor < 0.25) {
      // Manual monsoon mode is an explicit dispatcher/admin decision.
      weatherLabel = "Monsoon mode (manual)";
      weatherFactor = 0.25;
    }
  } else if (config.monsoonMode) {
    weatherLabel = "Monsoon mode (manual)";
    weatherFactor = 0.25;
    source = "Manual monsoon mode (weather feed unavailable)";
  } else {
    weatherLabel = "Weather feed unavailable";
    weatherFactor = 0;
    source = "Manual monsoon mode off (weather feed unavailable)";
  }

  const applied = !trafficAware && (peak.factor > 0 || weatherFactor > 0);
  const notes: string[] = [];
  if (trafficAware) {
    notes.push("ETA uses live traffic. No peak-hour or weather estimate is added.");
  } else {
    notes.push(`Prototype allowance: ${peak.label} (${peak.window}) +${Math.round(peak.factor * 100)}%`);
    notes.push(
      weatherFactor > 0
        ? `Prototype allowance: ${weatherLabel} +${Math.round(weatherFactor * 100)}% (${source}); unvalidated`
        : `${weatherLabel} (${source})`,
    );
  }

  return {
    applied,
    trafficAware,
    peak,
    weather: { label: weatherLabel, factor: weatherFactor, source, rainfallMm, monsoonMode: config.monsoonMode },
    notes,
  };
}

/** Total multiplier to apply to a non-traffic-aware road ETA. */
export function conditionMultiplier(c: EtaConditions): number {
  if (!c.applied) return 1;
  return 1 + Math.min(0.9, c.peak.factor + c.weather.factor);
}
