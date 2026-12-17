/**
 * Domain constants shared by UI and server. Mirrors the database enums so the
 * interface never invents a status the database would reject.
 */

export const EMERGENCY_CATEGORIES = [
  { key: "cardiac", label: "Cardiac", color: "var(--color-cat-cardiac)", description: "Chest pain, suspected MI, arrhythmia" },
  { key: "stroke", label: "Stroke", color: "var(--color-cat-stroke)", description: "FAST-positive, sudden deficit" },
  { key: "trauma", label: "Major trauma", color: "var(--color-cat-trauma)", description: "Falls, assault, crush injury" },
  { key: "road_accident", label: "Road accident", color: "var(--color-cat-road)", description: "Collision with injury" },
  { key: "obstetric", label: "Obstetric", color: "var(--color-cat-obstetric)", description: "Labour, haemorrhage, eclampsia" },
  { key: "general_critical", label: "General critical", color: "var(--color-cat-general)", description: "Other time-critical presentations" },
] as const;

export type EmergencyCategory = (typeof EMERGENCY_CATEGORIES)[number]["key"];

export function categoryMeta(key: string) {
  return EMERGENCY_CATEGORIES.find((c) => c.key === key) ?? EMERGENCY_CATEGORIES[5];
}

export const CASE_STATUSES = [
  "NEW", "TRIAGED", "MATCHING", "HOSPITAL_SELECTED", "AMBULANCE_ASSIGNED",
  "EN_ROUTE_TO_SCENE", "PATIENT_ONBOARD", "EN_ROUTE_TO_HOSPITAL", "ARRIVED",
  "HANDOFF_COMPLETED", "CLOSED", "CANCELLED", "BLOCKED", "REROUTING", "REQUIRES_REVIEW",
] as const;

export type CaseStatus = (typeof CASE_STATUSES)[number];

/** Human labels — never show raw enum text to a dispatcher. */
export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  NEW: "New",
  TRIAGED: "Triaged",
  MATCHING: "Matching hospitals",
  HOSPITAL_SELECTED: "Hospital selected",
  AMBULANCE_ASSIGNED: "Ambulance assigned",
  EN_ROUTE_TO_SCENE: "En route to scene",
  PATIENT_ONBOARD: "Patient onboard",
  EN_ROUTE_TO_HOSPITAL: "En route to hospital",
  ARRIVED: "Arrived at hospital",
  HANDOFF_COMPLETED: "Handoff completed",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
  BLOCKED: "Route blocked",
  REROUTING: "Rerouting",
  REQUIRES_REVIEW: "Requires review",
};

export const ACTIVE_CASE_STATUSES: CaseStatus[] = [
  "NEW", "TRIAGED", "MATCHING", "HOSPITAL_SELECTED", "AMBULANCE_ASSIGNED",
  "EN_ROUTE_TO_SCENE", "PATIENT_ONBOARD", "EN_ROUTE_TO_HOSPITAL", "ARRIVED",
  "BLOCKED", "REROUTING", "REQUIRES_REVIEW",
];

export function isActiveStatus(status: string) {
  return (ACTIVE_CASE_STATUSES as string[]).includes(status);
}

export const READINESS_META: Record<
  string,
  { label: string; fg: string; bg: string; description: string }
> = {
  ready: { label: "Ready", fg: "var(--color-ready)", bg: "var(--color-ready-soft)", description: "All required capabilities confirmed available" },
  limited: { label: "Limited", fg: "var(--color-limited)", bg: "var(--color-limited-soft)", description: "Eligible, but a desirable capability is constrained" },
  unavailable: { label: "Unavailable", fg: "var(--color-unavailable)", bg: "var(--color-unavailable-soft)", description: "An essential requirement is not met" },
  unknown: { label: "Unknown", fg: "var(--color-unknown)", bg: "var(--color-unknown-soft)", description: "Essential capacity has not been reported" },
  stale: { label: "Stale", fg: "var(--color-unknown)", bg: "var(--color-unknown-soft)", description: "Reported capacity is older than the freshness threshold" },
};

export const PROVENANCE_META: Record<string, { label: string; fg: string; bg: string }> = {
  real: { label: "Real data", fg: "var(--color-success)", bg: "var(--color-ready-soft)" },
  simulated: { label: "Simulated", fg: "var(--color-warning)", bg: "var(--color-limited-soft)" },
  manual: { label: "Manual entry", fg: "#252B35", bg: "#F1F5F9" },
  unknown: { label: "Unknown", fg: "#94A3B8", bg: "#F1F5F9" },
};

export const AMBULANCE_STATUS_META: Record<string, { label: string; fg: string; bg: string }> = {
  available: { label: "Available", fg: "#43866A", bg: "#E6F1EC" },
  assigned: { label: "Assigned", fg: "#D69A45", bg: "#FBF3E6" },
  en_route_to_scene: { label: "En route to scene", fg: "#D69A45", bg: "#FBF3E6" },
  at_scene: { label: "At scene", fg: "#252B35", bg: "#F1F5F9" },
  transporting: { label: "Transporting", fg: "#252B35", bg: "#F1F5F9" },
  at_hospital: { label: "At hospital", fg: "#252B35", bg: "#F1F5F9" },
  returning: { label: "Returning", fg: "#252B35", bg: "#F1F5F9" },
  out_of_service: { label: "Out of service", fg: "#94A3B8", bg: "#F1F5F9" },
  offline: { label: "Offline", fg: "#C65B5B", bg: "#FBECEC" },
};

export const PRE_ALERT_STATUS_META: Record<string, { label: string; fg: string; bg: string }> = {
  DRAFT: { label: "Draft", fg: "#94A3B8", bg: "#F1F5F9" },
  SENT: { label: "Sent", fg: "#252B35", bg: "#F1F5F9" },
  DELIVERED: { label: "Delivered", fg: "#252B35", bg: "#F1F5F9" },
  ACKNOWLEDGED: { label: "Acknowledged", fg: "#D69A45", bg: "#FBF3E6" },
  ACCEPTED: { label: "Accepted", fg: "#43866A", bg: "#E6F1EC" },
  PREPARING: { label: "Preparing", fg: "#D69A45", bg: "#FBF3E6" },
  READY: { label: "Ready", fg: "#43866A", bg: "#E6F1EC" },
  REJECTED: { label: "Rejected", fg: "#C65B5B", bg: "#FBECEC" },
  EXPIRED: { label: "Expired", fg: "#94A3B8", bg: "#F1F5F9" },
  CANCELLED: { label: "Cancelled", fg: "#94A3B8", bg: "#F1F5F9" },
};

export const VEHICLE_CATEGORY_LABEL: Record<string, string> = {
  bls: "BLS",
  als: "ALS",
  cardiac_als: "Cardiac ALS",
  neonatal: "Neonatal",
  patient_transport: "Patient transport",
};

/** Mumbai map defaults. */
export const MUMBAI_CENTER: [number, number] = [72.8777, 19.076];
export const MUMBAI_ZOOM = 11.2;
export const MUMBAI_BOUNDS: [[number, number], [number, number]] = [
  [72.75, 18.88],
  [73.12, 19.30],
];

/** The demonstration scenario, used by the "run demo" affordance. */
export const DEMO_SCENARIO = {
  label: "Cardiac emergency · Andheri",
  lat: 19.1197,
  lon: 72.8466,
  address: "Andheri Station Road (E), Andheri East, Mumbai",
  locality: "Andheri East",
  category: "cardiac" as EmergencyCategory,
  description:
    "Adult male, central chest pain radiating to the left arm, diaphoretic, onset 25 minutes ago. Reported by bystander.",
  symptoms: ["Chest pain", "Radiating to left arm", "Diaphoresis", "Shortness of breath"],
  acuity: "critical" as const,
};
