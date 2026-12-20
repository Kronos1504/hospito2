/**
 * Patient portal domain types.
 *
 * These mirror the shared emergency-management entities (emergencyCases,
 * ambulanceAssignments, ambulanceLocations, preAlerts, emergencyCaseEvents)
 * as flat, transport-friendly records. A Convex-backed adapter can implement
 * the same `PatientRequestView` contract later without UI changes.
 */

export type UrgencyLevel = "critical" | "high" | "moderate" | "low";
export type PatientEmergencyCategory =
  | "cardiac"
  | "stroke"
  | "accident_trauma"
  | "respiratory"
  | "obstetric"
  | "general";
export type ConversationLanguage = "en" | "hi" | "mr";
export type TriState = "yes" | "no" | "unknown";
export type RedFlagKey =
  | "unconscious"
  | "not_breathing"
  | "severe_bleeding"
  | "seizure"
  | "choking"
  | "blue_lips"
  | "poisoning"
  | "drowning";

export type IntakeFacts = {
  category: PatientEmergencyCategory | null;
  description: string;
  symptoms: string[];
  conscious: TriState | null;
  breathingDifficulty: TriState | null;
  severeBleeding: TriState | null;
  chestPain: TriState | null;
  strokeSigns: { weakness: TriState | null; speech: TriState | null; faceDroop: TriState | null };
  trapped: TriState | null;
  severePain: TriState | null;
  pregnancyEmergency: TriState | null;
  onsetLabel: string | null;
  onsetMinutes: number | null;
  redFlags: RedFlagKey[];
};

export type UrgencyBasisKey =
  | "red_flag"
  | "chest_pain_breathing"
  | "stroke_signs"
  | "heavy_bleeding"
  | "breathing_difficulty"
  | "unconscious"
  | "pregnancy_emergency"
  | "trapped"
  | "chest_pain"
  | "recent_onset"
  | "category_reported"
  | "stable_symptoms"
  | "insufficient_info";

export type IntakeSummary = {
  category: PatientEmergencyCategory;
  urgentHelp: boolean;
  urgency: UrgencyLevel;
  urgencyBasis: UrgencyBasisKey[];
  description: string;
  symptoms: string[];
  conscious: TriState | null;
  breathingDifficulty: TriState | null;
  severeBleeding: TriState | null;
  onsetLabel: string | null;
  redFlags: RedFlagKey[];
  disclaimer: string;
  generatedAt: number;
};

export type ChatMessage = {
  id: string;
  role: "assistant" | "patient";
  text: string;
  at: number;
  kind?: "text" | "summary" | "location";
};

export type AssistantState = {
  stage: "greeting" | "intake" | "summary";
  lang: ConversationLanguage;
  facts: IntakeFacts;
  asked: string[];
  pending: string | null;
  messages: ChatMessage[];
  summary: IntakeSummary | null;
  escalation: boolean;
};

/* ------------------------------- dispatch ------------------------------- */

export type RequestStatus =
  | "RECEIVED"
  | "ASSIGNING"
  | "ASSIGNED"
  | "EN_ROUTE_TO_SCENE"
  | "ARRIVING"
  | "PATIENT_PICKED_UP"
  | "EN_ROUTE_TO_HOSPITAL"
  | "HANDED_OVER"
  | "AMBULANCE_UNAVAILABLE";

export type TrackingStageKey =
  | "received"
  | "assigning"
  | "assigned"
  | "en_route"
  | "arriving"
  | "picked_up"
  | "en_route_hospital"
  | "handed_over";

export type HospitalCandidate = {
  id: string;
  name: string;
  area: string;
  category: string;
  categoryLabel: string;
  status: string;
  statusLabel: string;
  readiness: string;
  lat: number;
  lon: number;
};

export type AmbulanceCandidate = {
  id: string;
  code: string;
  status: string;
  lat: number;
  lon: number;
};

export type DispatchPlan = {
  ambulance: AmbulanceCandidate | null;
  initialHospitalId: string | null;
  hospitals: HospitalCandidate[];
  routeToScene: [number, number][];
  routeToHospital: [number, number][];
  routeProvider: string;
  routeSimulated: boolean;
  preferredCategory: string | null;
};

export type PatientLocation = {
  label: string;
  lat: number;
  lon: number;
  accuracyM: number | null;
  locality: string | null;
  address: string | null;
  source: "gps" | "landmark";
  sharedAt: number;
};

export type EmergencyRequestRecord = {
  id: string;
  emergencyId: string;
  createdAt: number;
  updatedAt: number;
  clientId: string;
  isSimulated: true;
  serviceMode: "simulated_dispatch";
  summary: IntakeSummary;
  location: PatientLocation;
  conversation: { lang: ConversationLanguage; messages: ChatMessage[] };
  dispatch: DispatchPlan;
};

export type TimelineEntry = {
  key: string;
  label: string;
  detail?: string;
  at: number;
  done: boolean;
  active: boolean;
};

export type PatientNotification = {
  id: string;
  at: number;
  tone: "info" | "success" | "warning" | "critical";
  title: string;
  body: string;
};

export type TrackedAmbulance = {
  id: string;
  code: string;
  registration: string;
  category: string;
  categoryLabel: string;
  status: string;
  statusLabel: string;
  crew: string;
  lat: number;
  lon: number;
  heading: number;
  etaMinutes: number | null;
  etaAt: number | null;
  lastUpdateAt: number;
  source: "simulated";
};

export type TrackedHospital = {
  id: string;
  name: string;
  area: string;
  categoryLabel: string;
  readinessLabel: string;
  lat: number;
  lon: number;
  travelMinutes: number | null;
  confirmed: boolean;
  confirmedAt: number | null;
  updatedAt: number | null;
  updated: boolean;
};

export type PatientRequestView = {
  id: string;
  emergencyId: string;
  createdAt: number;
  now: number;
  isSimulated: true;
  simulatedNotice: string;
  status: RequestStatus;
  statusLabel: string;
  statusDetail: string;
  activeStage: TrackingStageKey;
  urgency: UrgencyLevel;
  summary: IntakeSummary;
  location: PatientLocation;
  ambulance: TrackedAmbulance | null;
  hospital: TrackedHospital | null;
  route: {
    leg: "to_scene" | "to_hospital" | null;
    geometry: [number, number][];
    simulatedGeometry: boolean;
    provider: string;
  };
  ambulancePosition: { lat: number; lon: number; heading: number } | null;
  timeline: TimelineEntry[];
  notifications: PatientNotification[];
  latestNotification: PatientNotification | null;
};

export type PatientRequestListItem = {
  id: string;
  emergencyId: string;
  createdAt: number;
  status: RequestStatus;
  statusLabel: string;
  urgency: UrgencyLevel;
  category: PatientEmergencyCategory;
  locationLabel: string;
};
