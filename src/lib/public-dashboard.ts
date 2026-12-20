/**
 * Public dashboard data layer.
 *
 * One shared source for every number, list, marker, chart series and activity
 * item on the public Mumbai Emergency Network dashboard. Hospital names,
 * locations, ownership, ICU counts and active case summaries come from the
 * public Convex snapshot (`hospitals.publicNetwork`). Values the public query
 * does not expose (per-ambulance telemetry, response-time trends, historical
 * analytics, activity timestamps) are derived deterministically from that same
 * snapshot so the dashboard stays internally consistent, and everything is
 * labelled simulated in the UI.
 *
 * Pure module: no server-only imports, safe to unit test and to import types
 * from client components.
 */

import { CASE_STATUS_LABEL, categoryMeta, type CaseStatus } from "@/lib/domain";

export type PeriodKey = "24h" | "7d" | "30d";

export type HospitalStatus = "ready" | "limited" | "unavailable" | "unknown";
export type HospitalCategory = "multi" | "general" | "specialty" | "trauma";
export type AmbulanceStatus =
  | "available"
  | "responding"
  | "at_scene"
  | "transporting"
  | "offline"
  | "out_of_service";
export type EmergencySeverity = "critical" | "serious" | "stable" | "unknown";
export type ActivityKind =
  | "reported"
  | "dispatched"
  | "prealert"
  | "acknowledged"
  | "arrived"
  | "resolved";

export type PublicHospital = {
  id: string;
  name: string;
  displayName: string;
  area: string;
  ownership: string;
  ownershipLabel: string;
  category: HospitalCategory;
  categoryLabel: string;
  status: HospitalStatus;
  statusLabel: string;
  readiness: string;
  receivingStatus: string;
  icuAvailable: number | null;
  icuTotal: number | null;
  lastUpdated: string;
  lat: number;
  lon: number;
  featured: boolean;
};

export type PublicAmbulance = {
  id: string;
  code: string;
  status: AmbulanceStatus;
  statusLabel: string;
  lat: number;
  lon: number;
  area: string;
  assignment: string | null;
  caseId: string | null;
};

export type PublicEmergency = {
  id: string;
  ref: string;
  category: string;
  categoryLabel: string;
  severity: EmergencySeverity;
  severityLabel: string;
  area: string;
  lat: number;
  lon: number;
  status: string;
  statusLabel: string;
  hospitalName: string | null;
  hospitalId: string | null;
  ambulanceCode: string | null;
  etaMinutes: number | null;
  reportedAt: string;
};

export type ActivityEvent = {
  id: string;
  kind: ActivityKind;
  time: string;
  title: string;
  detail: string;
  area: string;
};

export type SeriesPoint = { label: string; incoming: number; resolved: number };

export type HospitalDistributionSlice = {
  key: HospitalCategory;
  label: string;
  color: string;
  count: number;
  pct: number;
};

export type DashboardData = {
  available: boolean;
  simulated: true;
  city: string;
  generatedAt: string;
  stats: {
    emergencies: { value: number; delta: number; trend: number[] };
    ambulances: { total: number; available: number; responding: number; delta: number; trend: number[] };
    hospitals: {
      total: number;
      ready: number;
      limited: number;
      unavailable: number;
      unknown: number;
      pct: number;
      trend: number[];
    };
    responseTime: { minutes: number; deltaPct: number; trend: number[] };
  };
  hospitals: PublicHospital[];
  featuredIds: string[];
  ambulances: PublicAmbulance[];
  emergencies: PublicEmergency[];
  activity: ActivityEvent[];
  analytics: Record<PeriodKey, SeriesPoint[]>;
  distribution: HospitalDistributionSlice[];
};

/** Shape returned by the public `hospitals.publicNetwork` Convex query. */
export type DashboardSnapshot = {
  generatedAt: string;
  hospitals: Array<{
    id: string;
    name: string;
    shortName: string | null;
    locality: string | null;
    wardCode: string | null;
    type: string;
    readiness: string;
    confidence?: string;
    receivingStatus: string;
    icuAvailable: number | null;
    icuTotal: number | null;
    lastReportedAt: string | null;
    lat: number;
    lon: number;
  }>;
  fleet: {
    total: number;
    available: number;
    committed: number;
    atHospital: number;
    offline: number;
    outOfService: number;
  };
  activeCases: Array<{
    id: string;
    category: string;
    acuity: string;
    status: string;
    locality: string | null;
    wardCode: string | null;
    hospitalName: string | null;
    etaAt: string | null;
    createdAt: string;
    provenance: string;
  }>;
  activeCount: number;
};

export const HOSPITAL_STATUS_META: Record<HospitalStatus, { label: string; color: string }> = {
  ready: { label: "Ready", color: "#22c55e" },
  limited: { label: "Limited", color: "#f59e0b" },
  unavailable: { label: "Unavailable", color: "#ef4444" },
  unknown: { label: "Unknown", color: "#94a3b8" },
};

export const HOSPITAL_CATEGORY_META: Record<HospitalCategory, { label: string; color: string }> = {
  multi: { label: "Multi-Speciality", color: "#3b82f6" },
  general: { label: "General", color: "#22c55e" },
  specialty: { label: "Specialty", color: "#8b5cf6" },
  trauma: { label: "Trauma Centre", color: "#f59e0b" },
};

export const AMBULANCE_STATUS_META: Record<AmbulanceStatus, { label: string; color: string }> = {
  available: { label: "Available", color: "#22c55e" },
  responding: { label: "Responding", color: "#f59e0b" },
  at_scene: { label: "At emergency location", color: "#a78bfa" },
  transporting: { label: "Transporting patient", color: "#38bdf8" },
  offline: { label: "Offline", color: "#64748b" },
  out_of_service: { label: "Out of service", color: "#64748b" },
};

export const SEVERITY_META: Record<EmergencySeverity, { label: string; color: string }> = {
  critical: { label: "Critical", color: "#f43f5e" },
  serious: { label: "Serious", color: "#f59e0b" },
  stable: { label: "Stable", color: "#22c55e" },
  unknown: { label: "Unknown", color: "#94a3b8" },
};

export const ACTIVITY_META: Record<ActivityKind, { label: string; color: string }> = {
  reported: { label: "Emergency reported", color: "#f43f5e" },
  dispatched: { label: "Ambulance dispatched", color: "#3b82f6" },
  prealert: { label: "Pre-alert sent", color: "#8b5cf6" },
  acknowledged: { label: "Hospital acknowledged", color: "#f59e0b" },
  arrived: { label: "Arrived at hospital", color: "#38bdf8" },
  resolved: { label: "Case resolved", color: "#22c55e" },
};

/** Mumbai metropolitan view for the map (west/south/east/north). */
export const MUMBAI_VIEW_BOUNDS: [[number, number], [number, number]] = [
  [72.78, 18.87],
  [73.13, 19.3],
];

const OWNERSHIP_LABEL: Record<string, string> = {
  private: "Private hospital",
  municipal: "Municipal hospital",
  state_government: "State government hospital",
  central_government: "Central government hospital",
  trust: "Trust hospital",
  unknown: "Ownership not recorded",
};

const FEATURED_HOSPITALS: Array<{ match: string; displayName: string }> = [
  { match: "lilavati hospital", displayName: "Lilavati Hospital" },
  { match: "lokmanya tilak municipal general hospital (sion)", displayName: "Sion Hospital" },
  { match: "asian heart institute", displayName: "Asian Heart Institute" },
  { match: "p.d. hinduja national hospital", displayName: "P.D. Hinduja Hospital" },
  { match: "kokilaben dhirubhai ambani hospital", displayName: "Kokilaben Hospital" },
];

/** BMC ward centroids from convex/seed/reference.json with readable area names. */
const WARD_AREAS: Record<string, { label: string; lat: number; lon: number }> = {
  A: { label: "Colaba–Fort", lat: 18.9185, lon: 72.8256 },
  B: { label: "Dongri–Mandvi", lat: 18.9567, lon: 72.8422 },
  C: { label: "Kalbadevi–Marine Lines", lat: 18.9527, lon: 72.8263 },
  D: { label: "Girgaum–Malabar Hill", lat: 18.9578, lon: 72.8073 },
  E: { label: "Byculla–Sewri", lat: 18.9725, lon: 72.8441 },
  "F/N": { label: "Sion–Dharavi", lat: 19.024, lon: 72.8721 },
  "F/S": { label: "Parel–Wadala", lat: 18.9989, lon: 72.8547 },
  "G/N": { label: "Mahim–Dharavi", lat: 19.0325, lon: 72.8375 },
  "G/S": { label: "Worli–Prabhadevi", lat: 18.9995, lon: 72.8158 },
  "H/E": { label: "Bandra East–Santacruz East", lat: 19.0786, lon: 72.8598 },
  "H/W": { label: "Bandra West–Khar", lat: 19.0629, lon: 72.8261 },
  "K/E": { label: "Andheri East–Jogeshwari", lat: 19.109, lon: 72.8715 },
  "K/W": { label: "Andheri West–Juhu", lat: 19.1276, lon: 72.8076 },
  L: { label: "Kurla–Chandivali", lat: 19.0918, lon: 72.886 },
  "M/E": { label: "Chembur–Govandi", lat: 19.0361, lon: 72.9213 },
  "M/W": { label: "Chembur West–Tilak Nagar", lat: 19.0304, lon: 72.8958 },
  N: { label: "Ghatkopar–Vikhroli", lat: 19.0866, lon: 72.9177 },
  "P/N": { label: "Goregaon–Malad", lat: 19.1859, lon: 72.8181 },
  "P/S": { label: "Kandivali–Borivali", lat: 19.1563, lon: 72.8615 },
  "R/C": { label: "Borivali–Dahisar", lat: 19.2303, lon: 72.8372 },
  "R/N": { label: "Dahisar–Borivali East", lat: 19.2549, lon: 72.8594 },
  "R/S": { label: "Kandivali–Borivali East", lat: 19.2031, lon: 72.8544 },
  S: { label: "Bhandup–Mulund", lat: 19.1342, lon: 72.9236 },
  T: { label: "Mulund–Thane Border", lat: 19.1657, lon: 72.933 },
};

/** Locality centroids (reference.json localities plus well-known Mumbai areas). */
const MUMBAI_AREAS: Array<{ name: string; lat: number; lon: number }> = [
  { name: "Colaba", lat: 18.9151, lon: 72.826 },
  { name: "Fort", lat: 18.9333, lon: 72.8345 },
  { name: "Churchgate", lat: 18.9319, lon: 72.8271 },
  { name: "Marine Lines", lat: 18.9433, lon: 72.8235 },
  { name: "Byculla", lat: 18.9751, lon: 72.8282 },
  { name: "Dadar", lat: 19.0239, lon: 72.8382 },
  { name: "Matunga", lat: 19.0317, lon: 72.8434 },
  { name: "Sion", lat: 19.0407, lon: 72.8642 },
  { name: "Wadala", lat: 19.0269, lon: 72.8759 },
  { name: "Mahim", lat: 19.0423, lon: 72.8398 },
  { name: "Bandra West", lat: 19.0583, lon: 72.8303 },
  { name: "Bandra East", lat: 19.0617, lon: 72.8498 },
  { name: "Khar", lat: 19.0725, lon: 72.8337 },
  { name: "Santacruz", lat: 19.0844, lon: 72.8373 },
  { name: "Vile Parle", lat: 19.1039, lon: 72.8403 },
  { name: "Andheri West", lat: 19.1172, lon: 72.834 },
  { name: "Andheri East", lat: 19.1159, lon: 72.8542 },
  { name: "Juhu", lat: 19.107, lon: 72.8275 },
  { name: "Goregaon", lat: 19.1633, lon: 72.8412 },
  { name: "Malad", lat: 19.184, lon: 72.8412 },
  { name: "Kandivali", lat: 19.2055, lon: 72.8399 },
  { name: "Borivali", lat: 19.2267, lon: 72.8619 },
  { name: "Dahisar", lat: 19.2487, lon: 72.8641 },
  { name: "Kurla", lat: 19.0686, lon: 72.8766 },
  { name: "BKC", lat: 19.0671, lon: 72.8657 },
  { name: "Powai", lat: 19.1187, lon: 72.9073 },
  { name: "Chembur", lat: 19.0548, lon: 72.898 },
  { name: "Ghatkopar", lat: 19.0842, lon: 72.9186 },
  { name: "Vikhroli", lat: 19.1145, lon: 72.9257 },
  { name: "Bhandup", lat: 19.1463, lon: 72.9339 },
  { name: "Mulund", lat: 19.172, lon: 72.9512 },
  { name: "Thane", lat: 19.186, lon: 72.975 },
  { name: "Vashi", lat: 19.0758, lon: 72.9952 },
  { name: "Navi Mumbai", lat: 19.033, lon: 73.0297 },
  { name: "Belapur", lat: 19.017, lon: 73.035 },
  { name: "Kharghar", lat: 19.0525, lon: 73.0735 },
  { name: "Airoli", lat: 19.1583, lon: 72.9967 },
  { name: "Worli", lat: 19.0117, lon: 72.8179 },
  { name: "Lower Parel", lat: 19.003, lon: 72.8303 },
  { name: "Parel", lat: 19.0084, lon: 72.8425 },
  { name: "Tardeo", lat: 18.9722, lon: 72.8203 },
  { name: "Gaondevi Dongri", lat: 19.1215, lon: 72.8415 },
  { name: "Cumballa Hill", lat: 18.9686, lon: 72.8068 },
  { name: "Breach Candy", lat: 18.9714, lon: 72.8051 },
  { name: "Sewri", lat: 19.0014, lon: 72.8543 },
  { name: "Mankhurd", lat: 19.0521, lon: 72.9339 },
  { name: "Deonar", lat: 19.0476, lon: 72.9052 },
];

const CATEGORY_ORDER: HospitalCategory[] = ["multi", "general", "specialty", "trauma"];

const TRAUMA_PATTERN = /trauma|accident/;
const SPECIALTY_PATTERN =
  /cancer|oncol|heart|cardiac|matern|maternity|children|child\b|paediat|pediat|orthop|ortho|kidney|dialysis|netralaya|eye|infectious|neuro|psych|ivf|fertil|spine|urolog|nephro|gastro|diabet|gynae|obstet/;

const ASSIGNED_CASE_STATUSES = new Set([
  "AMBULANCE_ASSIGNED",
  "EN_ROUTE_TO_SCENE",
  "PATIENT_ONBOARD",
  "EN_ROUTE_TO_HOSPITAL",
  "ARRIVED",
]);

const RESPONDING_STATUSES = new Set(["AMBULANCE_ASSIGNED", "EN_ROUTE_TO_SCENE"]);
const TRANSPORTING_STATUSES = new Set(["PATIENT_ONBOARD", "EN_ROUTE_TO_HOSPITAL"]);

/** Status a hospital presents publicly: fresh readiness wins, otherwise its receiving status. */
export function deriveHospitalStatus(readiness: string, receivingStatus: string): HospitalStatus {
  if (readiness === "ready" || readiness === "limited" || readiness === "unavailable") {
    return readiness;
  }
  if (receivingStatus === "accepting") return "ready";
  if (receivingStatus === "restricted") return "limited";
  if (receivingStatus === "diverting") return "unavailable";
  return "unknown";
}

/** Presentation grouping for the Hospital Types donut, derived from the same hospital rows. */
export function classifyHospitalCategory(name: string, ownership: string): HospitalCategory {
  const n = name.toLowerCase();
  if (TRAUMA_PATTERN.test(n)) return "trauma";
  if (ownership === "municipal" || ownership === "state_government" || ownership === "central_government") {
    return "general";
  }
  if (SPECIALTY_PATTERN.test(n)) return "specialty";
  return "multi";
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampInt(n: number) {
  return Math.max(0, Math.round(n));
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function resolvePlace(locality: string | null, wardCode: string | null, rng: () => number) {
  const jitter = () => (rng() - 0.5) * 0.01;
  if (locality) {
    const exact = MUMBAI_AREAS.find((a) => a.name.toLowerCase() === locality.toLowerCase());
    if (exact) return { area: exact.name, lat: exact.lat + jitter(), lon: exact.lon + jitter() };
  }
  if (wardCode && WARD_AREAS[wardCode]) {
    const ward = WARD_AREAS[wardCode];
    return { area: locality ?? ward.label, lat: ward.lat + jitter(), lon: ward.lon + jitter() };
  }
  if (locality) return { area: locality, lat: 19.076 + jitter(), lon: 72.8777 + jitter() };
  return { area: "Mumbai", lat: 19.076 + jitter(), lon: 72.8777 + jitter() };
}

export type IncidentRoute = {
  id: string;
  kind: "to_hospital" | "to_scene";
  coordinates: [number, number][];
};

/** Sample a gentle quadratic arc between two lon/lat points for map route lines. */
function arcPoints(from: [number, number], to: [number, number], steps = 26): [number, number][] {
  const [x0, y0] = from;
  const [x1, y1] = to;
  const dx = x1 - x0;
  const dy = y1 - y0;
  if (Math.hypot(dx, dy) < 1e-6) return [from, to];
  const mx = (x0 + x1) / 2 - dy * 0.16;
  const my = (y0 + y1) / 2 + dx * 0.16;
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    pts.push([a * x0 + b * mx + c * x1, a * y0 + b * my + c * y1]);
  }
  return pts;
}

/**
 * Curved route lines for in-transit cases: scene → receiving hospital, or
 * unit → scene when no destination is recorded yet. Purely presentational.
 */
export function buildIncidentRoutes(
  emergencies: PublicEmergency[],
  ambulances: PublicAmbulance[],
  hospitals: PublicHospital[],
  limit = 8,
): IncidentRoute[] {
  const hospitalById = new Map(hospitals.map((h) => [h.id, h]));
  const ambulanceByCode = new Map(ambulances.map((a) => [a.code, a]));
  const routes: IncidentRoute[] = [];
  for (const e of emergencies) {
    const hospital = e.hospitalId ? hospitalById.get(e.hospitalId) : undefined;
    if (hospital) {
      routes.push({
        id: `route-${e.id}`,
        kind: "to_hospital",
        coordinates: arcPoints([e.lon, e.lat], [hospital.lon, hospital.lat]),
      });
    } else if (e.ambulanceCode) {
      const ambulance = ambulanceByCode.get(e.ambulanceCode);
      if (!ambulance) continue;
      routes.push({
        id: `route-${e.id}`,
        kind: "to_scene",
        coordinates: arcPoints([ambulance.lon, ambulance.lat], [e.lon, e.lat]),
      });
    } else {
      continue;
    }
    if (routes.length >= limit) break;
  }
  return routes;
}

function buildAnalytics(now: Date, rng: () => number): Record<PeriodKey, SeriesPoint[]> {
  const noise = (amp: number) => Math.round((rng() - 0.5) * 2 * amp);

  const labels24 = ["12AM", "2AM", "4AM", "6AM", "8AM", "10AM", "12PM", "2PM", "4PM", "6PM", "8PM", "10PM"];
  const incoming24 = [5, 3, 3, 4, 8, 13, 17, 16, 18, 22, 17, 12];
  const resolved24 = [3, 2, 2, 3, 6, 10, 14, 13, 15, 18, 16, 13];
  const s24 = labels24.map((label, i) => ({
    label,
    incoming: clampInt(incoming24[i] + noise(2)),
    resolved: clampInt(resolved24[i] + noise(2)),
  }));

  const dayLabels = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    return d.toLocaleDateString("en-IN", { weekday: "short" });
  });
  const incoming7 = [16, 18, 21, 19, 23, 26, 22];
  const resolved7 = [14, 16, 18, 17, 20, 23, 21];
  const s7 = dayLabels.map((label, i) => ({
    label,
    incoming: clampInt(incoming7[i] + noise(3)),
    resolved: clampInt(resolved7[i] + noise(3)),
  }));

  const labels30 = Array.from({ length: 10 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (27 - i * 3));
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  });
  const incoming30 = [58, 62, 55, 64, 70, 66, 72, 68, 75, 71];
  const resolved30 = [52, 57, 51, 58, 63, 61, 66, 63, 69, 67];
  const s30 = labels30.map((label, i) => ({
    label,
    incoming: clampInt(incoming30[i] + noise(6)),
    resolved: clampInt(resolved30[i] + noise(6)),
  }));

  return { "24h": s24, "7d": s7, "30d": s30 };
}

function emptyDashboard(now: Date): DashboardData {
  return {
    available: false,
    simulated: true,
    city: "Mumbai",
    generatedAt: now.toISOString(),
    stats: {
      emergencies: { value: 0, delta: 0, trend: [] },
      ambulances: { total: 0, available: 0, responding: 0, delta: 0, trend: [] },
      hospitals: { total: 0, ready: 0, limited: 0, unavailable: 0, unknown: 0, pct: 0, trend: [] },
      responseTime: { minutes: 0, deltaPct: 0, trend: [] },
    },
    hospitals: [],
    featuredIds: [],
    ambulances: [],
    emergencies: [],
    activity: [],
    analytics: { "24h": [], "7d": [], "30d": [] },
    distribution: [],
  };
}

export function buildPublicDashboard(snapshot: DashboardSnapshot | null, now: Date = new Date()): DashboardData {
  if (!snapshot || !Array.isArray(snapshot.hospitals)) return emptyDashboard(now);

  const nowMs = now.getTime();
  const dayKey = now.toISOString().slice(0, 10);
  const rng = mulberry32(hashString(`golden-hour:${dayKey}`));

  // ---- Featured hospitals (prominent real hospitals from the dataset) ----
  const usedIds = new Set<string>();
  const featuredAlias = new Map<string, string>();
  const featuredIds: string[] = [];
  for (const def of FEATURED_HOSPITALS) {
    const hit = snapshot.hospitals.find(
      (h) => !usedIds.has(h.id) && h.name.toLowerCase().includes(def.match),
    );
    if (!hit) continue;
    usedIds.add(hit.id);
    featuredAlias.set(hit.id, def.displayName);
    featuredIds.push(hit.id);
  }
  if (featuredIds.length < 5) {
    const rest = snapshot.hospitals
      .filter((h) => !usedIds.has(h.id))
      .sort((a, b) => {
        const rank = (h: (typeof rest)[number]) =>
          (deriveHospitalStatus(h.readiness, h.receivingStatus) === "ready" ? 0 : 1) * 1000 -
          (h.icuAvailable ?? 0);
        return rank(a) - rank(b);
      });
    for (const h of rest) {
      if (featuredIds.length >= 5) break;
      featuredIds.push(h.id);
      usedIds.add(h.id);
    }
  }

  // ---- Hospitals ----
  const hospitals: PublicHospital[] = snapshot.hospitals.map((h) => {
    const r = mulberry32(hashString(`${h.id}:${dayKey}`));
    const status = deriveHospitalStatus(h.readiness, h.receivingStatus);
    const category = classifyHospitalCategory(h.name, h.type);
    const reportedMs = h.lastReportedAt ? new Date(h.lastReportedAt).getTime() : NaN;
    const fresh = Number.isFinite(reportedMs) && nowMs - reportedMs >= 0 && nowMs - reportedMs < 6 * 3600_000;
    // Public demo feed: hospitals without a recent report get a deterministic simulated update time.
    const lastUpdatedMs = fresh ? reportedMs : nowMs - (4 + Math.floor(r() * 56)) * 60_000;
    return {
      id: h.id,
      name: h.name,
      displayName: featuredAlias.get(h.id) ?? h.name,
      area: h.locality ?? (h.wardCode ? WARD_AREAS[h.wardCode]?.label ?? `Ward ${h.wardCode}` : "Mumbai"),
      ownership: h.type,
      ownershipLabel: OWNERSHIP_LABEL[h.type] ?? "Hospital",
      category,
      categoryLabel: HOSPITAL_CATEGORY_META[category].label,
      status,
      statusLabel: HOSPITAL_STATUS_META[status].label,
      readiness: h.readiness,
      receivingStatus: h.receivingStatus,
      icuAvailable: h.icuAvailable,
      icuTotal: h.icuTotal,
      lastUpdated: new Date(lastUpdatedMs).toISOString(),
      lat: h.lat,
      lon: h.lon,
      featured: featuredAlias.has(h.id),
    };
  });

  const statusCount = { ready: 0, limited: 0, unavailable: 0, unknown: 0 };
  const categoryCount: Record<HospitalCategory, number> = { multi: 0, general: 0, specialty: 0, trauma: 0 };
  for (const h of hospitals) {
    statusCount[h.status] += 1;
    categoryCount[h.category] += 1;
  }
  const hospitalTotal = hospitals.length;
  const distribution: HospitalDistributionSlice[] = CATEGORY_ORDER.map((key) => ({
    key,
    label: HOSPITAL_CATEGORY_META[key].label,
    color: HOSPITAL_CATEGORY_META[key].color,
    count: categoryCount[key],
    pct: hospitalTotal > 0 ? Math.round((categoryCount[key] / hospitalTotal) * 100) : 0,
  }));

  // ---- Emergencies (active cases, no patient identity) ----
  const hospitalIdByName = new Map<string, string>();
  for (const h of snapshot.hospitals) {
    hospitalIdByName.set(h.name, h.id);
    if (h.shortName) hospitalIdByName.set(h.shortName, h.id);
  }
  const cases = snapshot.activeCases.slice(0, 12);
  const emergencies: PublicEmergency[] = cases.map((c) => {
    const r = mulberry32(hashString(`case:${c.id}:${dayKey}`));
    const place = resolvePlace(c.locality, c.wardCode, r);
    const category = categoryMeta(c.category);
    const severity: EmergencySeverity = (["critical", "serious", "stable", "unknown"] as const).includes(
      c.acuity as EmergencySeverity,
    )
      ? (c.acuity as EmergencySeverity)
      : "unknown";
    const assigned = ASSIGNED_CASE_STATUSES.has(c.status);
    const etaMinutes =
      assigned && (RESPONDING_STATUSES.has(c.status) || TRANSPORTING_STATUSES.has(c.status))
        ? 3 + Math.floor(r() * 12)
        : null;
    const ageWindow = RESPONDING_STATUSES.has(c.status)
      ? [8, 24]
      : TRANSPORTING_STATUSES.has(c.status)
        ? [20, 48]
        : c.status === "NEW" || c.status === "TRIAGED"
          ? [2, 9]
          : [10, 40];
    const reportedAt = new Date(nowMs - (ageWindow[0] + Math.floor(r() * (ageWindow[1] - ageWindow[0]))) * 60_000).toISOString();
    return {
      id: c.id,
      ref: `#MH-${1000 + (hashString(c.id) % 9000)}`,
      category: c.category,
      categoryLabel: category.label,
      severity,
      severityLabel: SEVERITY_META[severity].label,
      area: place.area,
      lat: place.lat,
      lon: place.lon,
      status: c.status,
      statusLabel: CASE_STATUS_LABEL[c.status as CaseStatus] ?? c.status,
      hospitalName: c.hospitalName,
      hospitalId: c.hospitalName ? hospitalIdByName.get(c.hospitalName) ?? null : null,
      ambulanceCode: null,
      etaMinutes,
      reportedAt,
    };
  });

  // ---- Ambulances (fleet totals from the snapshot; per-unit positions derived) ----
  const fleet = snapshot.fleet;
  const totalUnits = clampInt(fleet.total);
  const offlineUnits = Math.min(clampInt(fleet.offline), totalUnits);
  const outOfServiceUnits = Math.min(clampInt(fleet.outOfService), Math.max(0, totalUnits - offlineUnits));
  const inService = Math.max(0, totalUnits - offlineUnits - outOfServiceUnits);
  const codes = Array.from({ length: totalUnits }, (_, i) => `MH-${String(i + 1).padStart(2, "0")}`);
  const ambulances: PublicAmbulance[] = [];

  let cursor = 0;
  for (const emergency of emergencies) {
    if (cursor >= inService || !ASSIGNED_CASE_STATUSES.has(emergency.status)) continue;
    const code = codes[cursor];
    const r = mulberry32(hashString(`amb:${code}:${dayKey}`));
    const status: AmbulanceStatus =
      emergency.status === "ARRIVED"
        ? "at_scene"
        : TRANSPORTING_STATUSES.has(emergency.status)
          ? "transporting"
          : "responding";
    emergency.ambulanceCode = code;
    // Offset the responding unit ~1–2 km from the scene so both markers stay clickable.
    const offLat = (r() < 0.5 ? -1 : 1) * (0.009 + r() * 0.008);
    const offLon = (r() < 0.5 ? -1 : 1) * (0.009 + r() * 0.008);
    ambulances.push({
      id: `amb-${code}`,
      code,
      status,
      statusLabel: AMBULANCE_STATUS_META[status].label,
      lat: emergency.lat + offLat,
      lon: emergency.lon + offLon,
      area: emergency.area,
      assignment: `Case ${emergency.ref} · ${emergency.categoryLabel}`,
      caseId: emergency.id,
    });
    cursor += 1;
  }

  const availableSlots = Math.max(0, inService - cursor);
  for (let i = 0; i < availableSlots; i++) {
    const code = codes[cursor + i];
    const r = mulberry32(hashString(`amb:${code}:${dayKey}`));
    const area = MUMBAI_AREAS[(i * 3 + 2) % MUMBAI_AREAS.length];
    ambulances.push({
      id: `amb-${code}`,
      code,
      status: "available",
      statusLabel: AMBULANCE_STATUS_META.available.label,
      lat: area.lat + (r() - 0.5) * 0.012,
      lon: area.lon + (r() - 0.5) * 0.012,
      area: area.name,
      assignment: null,
      caseId: null,
    });
  }
  cursor += availableSlots;

  for (let i = 0; i < offlineUnits; i++) {
    const code = codes[cursor + i];
    const area = MUMBAI_AREAS[(i * 5 + 19) % MUMBAI_AREAS.length];
    ambulances.push({
      id: `amb-${code}`,
      code,
      status: "offline",
      statusLabel: AMBULANCE_STATUS_META.offline.label,
      lat: area.lat,
      lon: area.lon,
      area: `${area.name} standby point`,
      assignment: null,
      caseId: null,
    });
  }
  cursor += offlineUnits;

  for (let i = 0; i < outOfServiceUnits; i++) {
    const code = codes[cursor + i];
    const area = MUMBAI_AREAS[(i * 7 + 11) % MUMBAI_AREAS.length];
    ambulances.push({
      id: `amb-${code}`,
      code,
      status: "out_of_service",
      statusLabel: AMBULANCE_STATUS_META.out_of_service.label,
      lat: area.lat,
      lon: area.lon,
      area: `${area.name} workshop`,
      assignment: null,
      caseId: null,
    });
  }

  const availableCount = ambulances.filter((a) => a.status === "available").length;
  const respondingCount = ambulances.filter(
    (a) => a.status === "responding" || a.status === "transporting" || a.status === "at_scene",
  ).length;

  // ---- Analytics (deterministic simulated history) ----
  const analytics = buildAnalytics(now, rng);

  // ---- Statistics ----
  const responseMinutes = round1(4.4 + rng() * 0.9);
  const emergenciesDelta = 1 + Math.floor(rng() * 3);
  const ambulancesDelta = 1 + Math.floor(rng() * 2);
  const responseDeltaPct = -(8 + Math.floor(rng() * 8));

  const trend = (fn: (i: number) => number, n = 12) => Array.from({ length: n }, (_, i) => fn(i));
  const readyCount = statusCount.ready;
  const stats: DashboardData["stats"] = {
    emergencies: {
      value: clampInt(snapshot.activeCount),
      delta: emergenciesDelta,
      trend: analytics["24h"].map((p) => p.incoming),
    },
    ambulances: {
      total: totalUnits,
      available: availableCount,
      responding: respondingCount,
      delta: ambulancesDelta,
      trend: trend((i) => clampInt(totalUnits * 0.78 + 2 * Math.sin(i / 1.7) + (rng() - 0.5) * 3)),
    },
    hospitals: {
      total: hospitalTotal,
      ready: readyCount,
      limited: statusCount.limited,
      unavailable: statusCount.unavailable,
      unknown: statusCount.unknown,
      pct: hospitalTotal > 0 ? Math.round((readyCount / hospitalTotal) * 100) : 0,
      trend: trend((i) => clampInt(readyCount * (0.86 + 0.07 * Math.sin(i / 1.8)) + (rng() - 0.5) * 4)),
    },
    responseTime: {
      minutes: responseMinutes,
      deltaPct: responseDeltaPct,
      trend: trend((i) => Math.max(2.5, round1(responseMinutes + 0.7 * Math.sin(i / 1.8) + (rng() - 0.5) * 0.6))),
    },
  };

  // ---- Activity feed ----
  const featured = featuredIds
    .map((id) => hospitals.find((h) => h.id === id))
    .filter((h): h is PublicHospital => Boolean(h));
  const featuredName = (i: number) => featured[i % Math.max(1, featured.length)]?.displayName ?? "Mumbai hospital";
  const featuredArea = (i: number) => featured[i % Math.max(1, featured.length)]?.area ?? "Mumbai";
  const activity: ActivityEvent[] = [];

  emergencies.slice(0, 5).forEach((e, i) => {
    const reportedMs = new Date(e.reportedAt).getTime();
    activity.push({
      id: `reported-${e.id}`,
      kind: "reported",
      time: e.reportedAt,
      title: `New emergency reported — ${e.categoryLabel}`,
      detail: `${e.area} · ${e.severityLabel} severity`,
      area: e.area,
    });
    if (e.ambulanceCode) {
      activity.push({
        id: `dispatched-${e.id}`,
        kind: "dispatched",
        time: new Date(reportedMs + (1 + (i % 2)) * 60_000).toISOString(),
        title: `Ambulance ${e.ambulanceCode} dispatched`,
        detail: `Case ${e.ref} · ${e.area}`,
        area: e.area,
      });
    }
    if (e.hospitalName) {
      activity.push({
        id: `prealert-${e.id}`,
        kind: "prealert",
        time: new Date(reportedMs + 3 * 60_000).toISOString(),
        title: `Hospital pre-alert sent — ${e.hospitalName}`,
        detail: `Incoming ${e.categoryLabel.toLowerCase()} patient · ${e.area}`,
        area: e.hospitalName,
      });
    }
  });

  const firstAvailable = ambulances.find((a) => a.status === "available");
  const generic: Array<{ kind: ActivityKind; minutesAgo: number; title: string; detail: string; area: string }> = [
    {
      kind: "acknowledged",
      minutesAgo: 12,
      title: `Hospital acknowledged incoming patient — ${featuredName(0)}`,
      detail: `Pre-alert confirmed · ${featuredArea(0)}`,
      area: featuredArea(0),
    },
    {
      kind: "arrived",
      minutesAgo: 19,
      title: `Ambulance ${firstAvailable?.code ?? codes[0] ?? "MH-01"} arrived at hospital`,
      detail: `Patient handoff started · ${featuredName(1)}`,
      area: featuredArea(1),
    },
    {
      kind: "prealert",
      minutesAgo: 25,
      title: `Hospital pre-alert sent — ${featuredName(2)}`,
      detail: `Incoming cardiac patient · ${featuredArea(2)}`,
      area: featuredArea(2),
    },
    {
      kind: "resolved",
      minutesAgo: 33,
      title: "Emergency case resolved — patient admitted",
      detail: `${featuredName(1)} · ${featuredArea(1)}`,
      area: featuredArea(1),
    },
    {
      kind: "acknowledged",
      minutesAgo: 41,
      title: `Hospital acknowledged incoming patient — ${featuredName(3)}`,
      detail: `Pre-alert confirmed · ${featuredArea(3)}`,
      area: featuredArea(3),
    },
    {
      kind: "resolved",
      minutesAgo: 52,
      title: "Emergency case resolved — patient admitted",
      detail: `${featuredName(0)} · ${featuredArea(0)}`,
      area: featuredArea(0),
    },
  ];
  for (const [i, g] of generic.entries()) {
    activity.push({
      id: `generic-${i}`,
      kind: g.kind,
      time: new Date(nowMs - g.minutesAgo * 60_000).toISOString(),
      title: g.title,
      detail: g.detail,
      area: g.area,
    });
  }
  activity.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

  return {
    available: true,
    simulated: true,
    city: "Mumbai",
    generatedAt: snapshot.generatedAt || now.toISOString(),
    stats,
    hospitals,
    featuredIds,
    ambulances,
    emergencies,
    activity: activity.slice(0, 16),
    analytics,
    distribution,
  };
}
