/**
 * Aggregate-only analytics and recent activity for the public dashboard.
 *
 * Pure helpers over case rows. They never return patient identity, clinical
 * notes, case numbers or precise coordinates — only counts, medians, IST day
 * buckets, general areas and public facility/vehicle call signs.
 */

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
export const PUBLIC_ANALYTICS_DAYS = 30;
const RESPONSE_TREND_DAYS = 12;
const ACTIVITY_LIMIT = 14;

export type PublicCaseLike = {
  _id: string;
  status: string;
  category: string;
  acuity: string;
  createdAt: number;
  atSceneAt?: number;
  handoffCompletedAt?: number;
  closedAt?: number;
  ambulanceAssignedAt?: number;
  arrivedHospitalAt?: number;
  locality?: string;
  wardCode?: string;
  destinationHospitalId?: string;
  currentAmbulanceId?: string;
};

export type PublicAnalytics = {
  /** IST days, oldest first, ending today. */
  daily: Array<{ day: string; incoming: number; resolved: number }>;
  /** Rolling 24h in twelve 2-hour IST-aligned buckets, oldest first. */
  hourly: Array<{ hour: number; incoming: number; resolved: number }>;
  newLast24h: number;
  newPrev24h: number;
  response: {
    /** Median minutes from call to ambulance on scene, last 30 days. */
    medianMin: number | null;
    /** Change in the median, last 7 days vs the 7 days before; null when not comparable. */
    deltaPct: number | null;
    /** Daily medians for the last 12 IST days (null on days without samples). */
    trend: Array<{ day: string; medianMin: number | null }>;
  };
};

export type PublicActivityKind = "reported" | "dispatched" | "arrived" | "resolved";

export type PublicActivityEvent = {
  id: string;
  kind: PublicActivityKind;
  at: string;
  category: string;
  acuity: string;
  locality: string | null;
  wardCode: string | null;
  hospitalName: string | null;
  ambulanceCode: string | null;
};

export function istDayKey(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function istHourOfDay(ms: number): number {
  return new Date(ms + IST_OFFSET_MS).getUTCHours();
}

function dayKeyToUtcMs(day: string): number {
  return Date.parse(`${day}T00:00:00.000Z`);
}

function shiftDay(day: string, deltaDays: number): string {
  return new Date(dayKeyToUtcMs(day) + deltaDays * DAY_MS).toISOString().slice(0, 10);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** A case counts as resolved once handoff is recorded or the case is closed. */
function resolvedAt(c: PublicCaseLike): number | undefined {
  return c.handoffCompletedAt ?? c.closedAt;
}

export function buildPublicAnalytics(cases: PublicCaseLike[], nowMs: number): PublicAnalytics {
  const today = istDayKey(nowMs);
  const days: string[] = [];
  for (let i = PUBLIC_ANALYTICS_DAYS - 1; i >= 0; i -= 1) days.push(shiftDay(today, -i));
  const dayIndex = new Map(days.map((day, i) => [day, i]));
  const daily = days.map((day) => ({ day, incoming: 0, resolved: 0 }));

  for (const c of cases) {
    const incoming = dayIndex.get(istDayKey(c.createdAt));
    if (incoming !== undefined) daily[incoming].incoming += 1;
    const resolved = resolvedAt(c);
    if (resolved !== undefined) {
      const idx = dayIndex.get(istDayKey(resolved));
      if (idx !== undefined) daily[idx].resolved += 1;
    }
  }

  // Rolling 24h in twelve 2-hour IST-aligned buckets ending with the current one.
  const currentBucketStart =
    Math.floor((nowMs + IST_OFFSET_MS) / TWO_HOURS_MS) * TWO_HOURS_MS - IST_OFFSET_MS;
  const firstBucketStart = currentBucketStart - 11 * TWO_HOURS_MS;
  const hourly = Array.from({ length: 12 }, (_, i) => ({
    hour: istHourOfDay(firstBucketStart + i * TWO_HOURS_MS),
    incoming: 0,
    resolved: 0,
  }));
  const addToHour = (t: number, key: "incoming" | "resolved") => {
    const idx = Math.floor((t - firstBucketStart) / TWO_HOURS_MS);
    if (idx >= 0 && idx < hourly.length) hourly[idx][key] += 1;
  };
  for (const c of cases) {
    addToHour(c.createdAt, "incoming");
    const resolved = resolvedAt(c);
    if (resolved !== undefined) addToHour(resolved, "resolved");
  }

  const newLast24h = cases.filter(
    (c) => c.createdAt <= nowMs && nowMs - c.createdAt < DAY_MS,
  ).length;
  const newPrev24h = cases.filter(
    (c) => nowMs - c.createdAt >= DAY_MS && nowMs - c.createdAt < 2 * DAY_MS,
  ).length;

  // Response time: call → ambulance on scene (minutes), capped at 4h to drop bad rows.
  const samplesByDay = new Map<string, number[]>();
  const allSamples: number[] = [];
  const last7: number[] = [];
  const prev7: number[] = [];
  const todayMs = dayKeyToUtcMs(today);
  for (const c of cases) {
    if (c.atSceneAt === undefined) continue;
    const minutes = (c.atSceneAt - c.createdAt) / 60_000;
    if (minutes < 0 || minutes >= 240) continue;
    const day = istDayKey(c.createdAt);
    if (!dayIndex.has(day)) continue;
    allSamples.push(minutes);
    const ageDays = Math.round((todayMs - dayKeyToUtcMs(day)) / DAY_MS);
    if (ageDays < 7) last7.push(minutes);
    else if (ageDays < 14) prev7.push(minutes);
    const list = samplesByDay.get(day) ?? [];
    list.push(minutes);
    samplesByDay.set(day, list);
  }
  const medianMin = median(allSamples);
  const recentMedian = median(last7);
  const priorMedian = median(prev7);
  const deltaPct =
    recentMedian !== null && priorMedian !== null && priorMedian > 0
      ? Math.round(((recentMedian - priorMedian) / priorMedian) * 100)
      : null;
  const trend = days.slice(-RESPONSE_TREND_DAYS).map((day) => {
    const m = median(samplesByDay.get(day) ?? []);
    return { day, medianMin: m === null ? null : round1(m) };
  });

  return {
    daily,
    hourly,
    newLast24h,
    newPrev24h,
    response: {
      medianMin: medianMin === null ? null : round1(medianMin),
      deltaPct,
      trend,
    },
  };
}

function hashId(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Recent network events built from real case timestamps, newest first.
 * Event ids are hashed so resolved case ids are not exposed.
 */
export function buildPublicActivity(
  cases: PublicCaseLike[],
  hospitalNameById: Map<string, string>,
  ambulanceCodeById: Map<string, string>,
  nowMs: number,
  limit = ACTIVITY_LIMIT,
): PublicActivityEvent[] {
  const events: Array<{ ms: number; event: PublicActivityEvent }> = [];
  const push = (
    c: PublicCaseLike,
    kind: PublicActivityKind,
    ms: number,
    base: Pick<
      PublicActivityEvent,
      "category" | "acuity" | "locality" | "wardCode" | "hospitalName" | "ambulanceCode"
    >,
  ) => {
    events.push({
      ms,
      event: {
        id: `evt-${hashId(`${c._id}:${kind}`)}`,
        kind,
        at: new Date(ms).toISOString(),
        ...base,
      },
    });
  };

  for (const c of cases) {
    if (c.createdAt > nowMs) continue;
    const base = {
      category: c.category,
      acuity: c.acuity,
      locality: c.locality ?? null,
      wardCode: c.wardCode ?? null,
      hospitalName: c.destinationHospitalId
        ? hospitalNameById.get(c.destinationHospitalId) ?? null
        : null,
      ambulanceCode: c.currentAmbulanceId
        ? ambulanceCodeById.get(c.currentAmbulanceId) ?? null
        : null,
    };
    push(c, "reported", c.createdAt, base);
    if (c.ambulanceAssignedAt !== undefined && c.ambulanceAssignedAt <= nowMs) {
      push(c, "dispatched", c.ambulanceAssignedAt, base);
    }
    if (c.arrivedHospitalAt !== undefined && c.arrivedHospitalAt <= nowMs) {
      push(c, "arrived", c.arrivedHospitalAt, base);
    }
    const resolved = resolvedAt(c);
    if (resolved !== undefined && resolved <= nowMs) {
      push(c, "resolved", resolved, base);
    }
  }

  events.sort((a, b) => b.ms - a.ms);
  return events.slice(0, limit).map((e) => e.event);
}
