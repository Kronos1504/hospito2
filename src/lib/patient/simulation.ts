/**
 * Simulated patient dispatch engine.
 *
 * Turns a stored EmergencyRequestRecord into a time-based view that follows
 * the shared emergency lifecycle (request received → assignment → en route →
 * arriving → picked up → en route to hospital → handover). The progression is
 * a pure function of (record, now), so polling the API is enough for live
 * updates and the portal stays consistent across tabs.
 *
 * This is a dispatch SIMULATION for the demonstration environment. The UI
 * labels it clearly. Swapping to the real Convex lifecycle means replacing
 * `buildDispatchPlan()` and `computeRequestView()` with an adapter that reads
 * `emergencyCases`, `ambulanceAssignments` and `ambulanceLocations`.
 */

import { haversineKm } from "@/lib/geo";
import type {
  AmbulanceCandidate,
  DispatchPlan,
  EmergencyRequestRecord,
  HospitalCandidate,
  PatientEmergencyCategory,
  PatientNotification,
  PatientRequestView,
  RequestStatus,
  TimelineEntry,
  TrackingStageKey,
  TrackedAmbulance,
  TrackedHospital,
  UrgencyLevel,
} from "./types";

/** 1 simulated minute = 4 real seconds, so the whole journey demos in ~85s. */
export const SIM_MINUTE_MS = 4_000;

/** Journey schedule in simulated minutes from request creation. */
export const SIM_SCHEDULE = {
  assigningAt: 0.6,
  assignedAt: 1.0,
  enRouteAt: 1.5,
  reassessAt: 5.0,
  arrivingAt: 6.0,
  pickedUpAt: 8.0,
  enRouteHospitalAt: 8.5,
  handoverAt: 20.5,
} as const;

export const STAGE_ORDER: TrackingStageKey[] = [
  "received",
  "assigning",
  "assigned",
  "en_route",
  "arriving",
  "picked_up",
  "en_route_hospital",
  "handed_over",
];

export const STAGE_LABEL: Record<TrackingStageKey, string> = {
  received: "Request received",
  assigning: "Ambulance being assigned",
  assigned: "Ambulance assigned",
  en_route: "Ambulance on the way",
  arriving: "Ambulance arriving",
  picked_up: "Patient picked up",
  en_route_hospital: "En route to hospital",
  handed_over: "Patient handed over",
};

export const STATUS_LABEL: Record<RequestStatus, string> = {
  RECEIVED: "Request received",
  ASSIGNING: "Awaiting ambulance assignment",
  ASSIGNED: "Ambulance assigned",
  EN_ROUTE_TO_SCENE: "Ambulance on the way",
  ARRIVING: "Ambulance arriving",
  PATIENT_PICKED_UP: "Patient picked up",
  EN_ROUTE_TO_HOSPITAL: "En route to hospital",
  HANDED_OVER: "Patient handed over",
  AMBULANCE_UNAVAILABLE: "Ambulance unavailable",
};

const PREFERRED_HOSPITAL_CATEGORY: Record<PatientEmergencyCategory, string | null> = {
  cardiac: "specialty",
  stroke: "multi",
  accident_trauma: "trauma",
  respiratory: "multi",
  obstetric: "multi",
  general: null,
};

const AMBULANCE_CATEGORY_LABEL: Record<string, { category: string; label: string }> = {
  cardiac_als: { category: "cardiac_als", label: "Cardiac ALS" },
  als: { category: "als", label: "Advanced life support (ALS)" },
  bls: { category: "bls", label: "Basic life support (BLS)" },
};

function pickAmbulanceFor(category: PatientEmergencyCategory, code: string) {
  if (category === "cardiac" || category === "stroke") return AMBULANCE_CATEGORY_LABEL.cardiac_als;
  if (category === "respiratory" || category === "obstetric" || category === "accident_trauma") {
    return AMBULANCE_CATEGORY_LABEL.als;
  }
  // Deterministic alternate between BLS and ALS for general emergencies.
  const digit = Number(code.replace(/\D/g, "")) || 0;
  return digit % 2 === 0 ? AMBULANCE_CATEGORY_LABEL.bls : AMBULANCE_CATEGORY_LABEL.als;
}

function simulatedRegistration(code: string) {
  const digits = (code.replace(/\D/g, "") || "01").padStart(2, "0").slice(-2);
  return `MH-${digits}-GH-${4000 + Number(digits) * 37}`;
}

function straightLine(from: [number, number], to: [number, number]): [number, number][] {
  const steps = 24;
  const points: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps;
    points.push([from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f]);
  }
  return points;
}

/** Position along a [lon, lat] polyline at fraction 0..1 (by distance). */
export function pointAlong(route: [number, number][], fraction: number): { lon: number; lat: number; heading: number } {
  if (!route.length) return { lon: 72.8777, lat: 19.076, heading: 0 };
  if (route.length === 1) return { lon: route[0][0], lat: route[0][1], heading: 0 };
  const f = Math.min(1, Math.max(0, fraction));
  const segLen: number[] = [];
  let total = 0;
  for (let i = 1; i < route.length; i += 1) {
    const dx = route[i][0] - route[i - 1][0];
    const dy = route[i][1] - route[i - 1][1];
    const len = Math.hypot(dx, dy);
    segLen.push(len);
    total += len;
  }
  if (total === 0) return { lon: route[0][0], lat: route[0][1], heading: 0 };
  let target = f * total;
  for (let i = 0; i < segLen.length; i += 1) {
    if (target <= segLen[i] || i === segLen.length - 1) {
      const local = segLen[i] === 0 ? 0 : target / segLen[i];
      const [x1, y1] = route[i];
      const [x2, y2] = route[i + 1];
      const heading = (Math.atan2(x2 - x1, y2 - y1) * 180) / Math.PI;
      return {
        lon: x1 + (x2 - x1) * local,
        lat: y1 + (y2 - y1) * local,
        heading: (heading + 360) % 360,
      };
    }
    target -= segLen[i];
  }
  const last = route[route.length - 1];
  return { lon: last[0], lat: last[1], heading: 0 };
}

/* --------------------------- selection helpers -------------------------- */

function nearestReady(
  patient: { lat: number; lon: number },
  hospitals: HospitalCandidate[],
  filter?: (h: HospitalCandidate) => boolean,
): { hospital: HospitalCandidate; km: number } | null {
  const pools = [
    hospitals.filter((h) => h.status === "ready" && (!filter || filter(h))),
    hospitals.filter((h) => h.status === "ready"),
    hospitals.filter((h) => h.status === "limited"),
  ];
  for (const pool of pools) {
    let best: { hospital: HospitalCandidate; km: number } | null = null;
    for (const h of pool) {
      const km = haversineKm(patient, { lat: h.lat, lon: h.lon });
      if (!best || km < best.km) best = { hospital: h, km };
    }
    if (best) return best;
  }
  return null;
}

export function selectNearestAmbulance(
  patient: { lat: number; lon: number },
  ambulances: AmbulanceCandidate[],
): AmbulanceCandidate | null {
  const available = ambulances.filter((a) => a.status === "available");
  let best: { a: AmbulanceCandidate; km: number } | null = null;
  for (const a of available) {
    const km = haversineKm(patient, { lat: a.lat, lon: a.lon });
    if (!best || km < best.km) best = { a, km };
  }
  return best?.a ?? null;
}

export function selectInitialHospital(
  patient: { lat: number; lon: number },
  hospitals: HospitalCandidate[],
): HospitalCandidate | null {
  return nearestReady(patient, hospitals)?.hospital ?? null;
}

/**
 * Re-evaluates the destination once the ambulance is on the way: if a ready
 * hospital matching the emergency's preferred category is within reach of the
 * current choice, the destination is updated. Deterministic for the data.
 */
export function selectUpdatedHospital(
  patient: { lat: number; lon: number },
  hospitals: HospitalCandidate[],
  current: HospitalCandidate | null,
  preferredCategory: string | null,
): HospitalCandidate | null {
  if (!current || !preferredCategory || current.category === preferredCategory) return current;
  let currentKm = haversineKm(patient, { lat: current.lat, lon: current.lon });
  if (hospitals.length) {
    const found = hospitals.find((h) => h.id === current.id);
    if (found) currentKm = haversineKm(patient, { lat: found.lat, lon: found.lon });
  }
  const preferred = nearestReady(patient, hospitals, (h) => h.category === preferredCategory);
  if (!preferred) return current;
  if (preferred.km <= currentKm * 1.15 && preferred.hospital.id !== current.id) {
    return preferred.hospital;
  }
  return current;
}

/* ----------------------------- dispatch plan ---------------------------- */

export function buildDispatchPlan(input: {
  category: PatientEmergencyCategory;
  location: { lat: number; lon: number };
  hospitals: HospitalCandidate[];
  ambulances: AmbulanceCandidate[];
  routes?: { toScene: [number, number][]; toHospital: [number, number][]; provider: string };
}): DispatchPlan {
  const preferredCategory = PREFERRED_HOSPITAL_CATEGORY[input.category];
  const ambulance = selectNearestAmbulance(input.location, input.ambulances);
  const initial = selectInitialHospital(input.location, input.hospitals);

  const sceneTarget: [number, number] = [input.location.lon, input.location.lat];
  const sceneStart: [number, number] = ambulance ? [ambulance.lon, ambulance.lat] : sceneTarget;
  const hospitalPoint: [number, number] = initial ? [initial.lon, initial.lat] : sceneTarget;

  const toScene =
    input.routes?.toScene?.length && input.routes.toScene.length > 1
      ? input.routes.toScene
      : straightLine(sceneStart, sceneTarget);
  const toHospital =
    input.routes?.toHospital?.length && input.routes.toHospital.length > 1
      ? input.routes.toHospital
      : straightLine(sceneTarget, hospitalPoint);

  return {
    ambulance,
    initialHospitalId: initial?.id ?? null,
    hospitals: input.hospitals,
    routeToScene: toScene,
    routeToHospital: toHospital,
    routeProvider: input.routes?.provider ?? "straight_line",
    routeSimulated: !(input.routes?.toScene?.length && input.routes.toScene.length > 1),
    preferredCategory,
  };
}

/* ------------------------------- view build ----------------------------- */

type ScheduleEvent = {
  key: string;
  at: number;
  label: string;
  detail?: string;
  tone: PatientNotification["tone"];
  title: string;
  body: string;
};

function statusAt(t: number): RequestStatus {
  if (t < SIM_SCHEDULE.assigningAt) return "RECEIVED";
  if (t < SIM_SCHEDULE.assignedAt) return "ASSIGNING";
  if (t < SIM_SCHEDULE.enRouteAt) return "ASSIGNED";
  if (t < SIM_SCHEDULE.arrivingAt) return "EN_ROUTE_TO_SCENE";
  if (t < SIM_SCHEDULE.pickedUpAt) return "ARRIVING";
  if (t < SIM_SCHEDULE.enRouteHospitalAt) return "PATIENT_PICKED_UP";
  if (t < SIM_SCHEDULE.handoverAt) return "EN_ROUTE_TO_HOSPITAL";
  return "HANDED_OVER";
}

function stageForStatus(status: RequestStatus): TrackingStageKey {
  switch (status) {
    case "RECEIVED":
      return "received";
    case "ASSIGNING":
      return "assigning";
    case "ASSIGNED":
      return "assigned";
    case "EN_ROUTE_TO_SCENE":
      return "en_route";
    case "ARRIVING":
      return "arriving";
    case "PATIENT_PICKED_UP":
      return "picked_up";
    case "EN_ROUTE_TO_HOSPITAL":
      return "en_route_hospital";
    case "HANDED_OVER":
      return "handed_over";
    default:
      return "received";
  }
}

export function simulateNow(record: EmergencyRequestRecord, now: number) {
  return Math.max(0, (now - record.createdAt) / SIM_MINUTE_MS);
}

/** Simulated minutes since creation at which an event timestamp occurs. */
export function eventAt(record: EmergencyRequestRecord, simMinutes: number): number {
  return record.createdAt + Math.round(simMinutes * SIM_MINUTE_MS);
}

/**
 * Builds the public patient view for a request at `now`.
 * Never exposes crew contact details or internal operational notes.
 */
export function computeRequestView(record: EmergencyRequestRecord, now: number = Date.now()): PatientRequestView {
  const t = simulateNow(record, now);
  const plan = record.dispatch;
  const patientPoint = { lat: record.location.lat, lon: record.location.lon };
  const unavailable = !plan.ambulance;

  const base: PatientRequestView = {
    id: record.id,
    emergencyId: record.emergencyId,
    createdAt: record.createdAt,
    now,
    isSimulated: true,
    simulatedNotice:
      "Demonstration mode: dispatch, ambulance movement and crew details are simulated. No real ambulance is sent. If this is a real emergency, call 112 or 108 now.",
    status: unavailable ? "AMBULANCE_UNAVAILABLE" : "RECEIVED",
    statusLabel: unavailable ? STATUS_LABEL.AMBULANCE_UNAVAILABLE : STATUS_LABEL.RECEIVED,
    statusDetail: "",
    activeStage: "received",
    urgency: record.summary.urgency,
    summary: record.summary,
    location: record.location,
    ambulance: null,
    hospital: null,
    route: { leg: null, geometry: [], simulatedGeometry: true, provider: plan.routeProvider },
    ambulancePosition: null,
    timeline: [],
    notifications: [],
    latestNotification: null,
  };

  if (unavailable) {
    const events: ScheduleEvent[] = [
      {
        key: "received",
        at: 0,
        label: "Emergency request submitted.",
        tone: "info",
        title: "Emergency request submitted",
        body: `Your request ${record.emergencyId} was recorded by the simulated dispatch desk.`,
      },
      {
        key: "unavailable",
        at: 0.2,
        label: "No simulated ambulance is available.",
        detail: "Call 108 for an ambulance or ask someone nearby for help.",
        tone: "critical",
        title: "Ambulance unavailable in simulation",
        body: "No simulated ambulance is available right now. Call 108 for an ambulance. This demo cannot dispatch a real vehicle.",
      },
    ];
    const timeline: TimelineEntry[] = events
      .filter((e) => t >= e.at)
      .map((e) => ({ key: e.key, label: e.label, detail: e.detail, at: eventAt(record, e.at), done: true, active: e.key === "unavailable" }));
    const notifications = events
      .filter((e) => t >= e.at)
      .map((e) => ({ id: e.key, at: eventAt(record, e.at), tone: e.tone, title: e.title, body: e.body }));
    return {
      ...base,
      statusDetail: "No simulated ambulance is available. Call 108 for an ambulance now.",
      timeline,
      notifications,
      latestNotification: notifications[notifications.length - 1] ?? null,
    };
  }

  const ambulance = plan.ambulance as AmbulanceCandidate;
  const status = statusAt(t);
  const activeStage = stageForStatus(status);

  const initialHospital =
    plan.hospitals.find((h) => h.id === plan.initialHospitalId) ?? null;
  let hospitalCandidate: HospitalCandidate | null = initialHospital;
  let destinationUpdated = false;
  if (t >= SIM_SCHEDULE.reassessAt && initialHospital) {
    const updated = selectUpdatedHospital(patientPoint, plan.hospitals, initialHospital, plan.preferredCategory);
    if (updated && updated.id !== initialHospital.id) {
      hospitalCandidate = updated;
      destinationUpdated = true;
    }
  }

  const categoryInfo = pickAmbulanceFor(record.summary.category, ambulance.code);

  // --- Ambulance position & route shown -----------------------------------
  let position: { lat: number; lon: number; heading: number };
  let leg: "to_scene" | "to_hospital" | null;
  let geometry: [number, number][];
  if (t < SIM_SCHEDULE.assignedAt) {
    position = { lat: ambulance.lat, lon: ambulance.lon, heading: 0 };
    leg = "to_scene";
    geometry = plan.routeToScene;
  } else if (t < SIM_SCHEDULE.pickedUpAt) {
    const span = SIM_SCHEDULE.arrivingAt - SIM_SCHEDULE.assignedAt;
    const progress = Math.min(1, Math.max(0, (t - SIM_SCHEDULE.assignedAt) / span));
    // While "arriving" (last simulated minute) the vehicle holds at 92% of the route.
    const fraction = status === "ARRIVING" ? 0.92 : progress * 0.92;
    position = pointAlong(plan.routeToScene, fraction);
    leg = "to_scene";
    geometry = plan.routeToScene;
  } else if (t < SIM_SCHEDULE.enRouteHospitalAt) {
    const end = plan.routeToScene[plan.routeToScene.length - 1];
    position = { lat: record.location.lat, lon: record.location.lon, heading: 0 };
    if (end) position = { lat: end[1], lon: end[0], heading: 0 };
    leg = "to_hospital";
    geometry = plan.routeToHospital;
  } else {
    const span = SIM_SCHEDULE.handoverAt - SIM_SCHEDULE.enRouteHospitalAt;
    const fraction = Math.min(1, Math.max(0, (t - SIM_SCHEDULE.enRouteHospitalAt) / span));
    position = pointAlong(plan.routeToHospital, fraction);
    leg = "to_hospital";
    geometry = plan.routeToHospital;
  }

  // --- ETA ----------------------------------------------------------------
  let etaMinutes: number | null = null;
  let etaAt: number | null = null;
  if (status === "ASSIGNED" || status === "EN_ROUTE_TO_SCENE") {
    etaMinutes = Math.max(1, Math.ceil(SIM_SCHEDULE.arrivingAt - t));
    etaAt = eventAt(record, SIM_SCHEDULE.arrivingAt);
  } else if (status === "ARRIVING") {
    etaMinutes = 0;
    etaAt = eventAt(record, SIM_SCHEDULE.arrivingAt);
  } else if (status === "EN_ROUTE_TO_HOSPITAL") {
    etaMinutes = Math.max(1, Math.ceil(SIM_SCHEDULE.handoverAt - t));
    etaAt = eventAt(record, SIM_SCHEDULE.handoverAt);
  } else if (status === "HANDED_OVER") {
    etaMinutes = 0;
    etaAt = eventAt(record, SIM_SCHEDULE.handoverAt);
  }

  const hospital: TrackedHospital | null = hospitalCandidate
    ? {
        id: hospitalCandidate.id,
        name: hospitalCandidate.name,
        area: hospitalCandidate.area,
        categoryLabel: hospitalCandidate.categoryLabel,
        readinessLabel: hospitalCandidate.statusLabel,
        lat: hospitalCandidate.lat,
        lon: hospitalCandidate.lon,
        travelMinutes: eventAt(record, SIM_SCHEDULE.handoverAt) > now ? Math.max(1, Math.ceil(SIM_SCHEDULE.handoverAt - Math.max(t, SIM_SCHEDULE.enRouteHospitalAt))) : 0,
        confirmed: true,
        confirmedAt: eventAt(record, SIM_SCHEDULE.assignedAt),
        updatedAt: destinationUpdated ? eventAt(record, SIM_SCHEDULE.reassessAt) : null,
        updated: destinationUpdated,
      }
    : null;

  // --- Timeline & notifications ------------------------------------------
  const events: ScheduleEvent[] = [
    {
      key: "received",
      at: 0,
      label: "Emergency request submitted.",
      tone: "info",
      title: "Emergency request submitted",
      body: `Your request ${record.emergencyId} was created. Dispatch has been notified (simulated).`,
    },
    {
      key: "assigning",
      at: SIM_SCHEDULE.assigningAt,
      label: "Emergency information received by dispatch.",
      tone: "info",
      title: "Dispatch received your request",
      body: "The simulated dispatch desk is finding the nearest available ambulance.",
    },
    {
      key: "assigned",
      at: SIM_SCHEDULE.assignedAt,
      label: "Ambulance assigned.",
      detail: `${ambulance.code}${hospitalCandidate ? ` · ${hospitalCandidate.name}` : ""}`,
      tone: "success",
      title: "Ambulance assigned",
      body: `Ambulance ${ambulance.code} has been assigned to your request (simulated).`,
    },
    {
      key: "en_route",
      at: SIM_SCHEDULE.enRouteAt,
      label: "Ambulance started towards your location.",
      tone: "success",
      title: "Ambulance on the way",
      body: `Ambulance ${ambulance.code} is heading to your location.`,
    },
  ];
  if (destinationUpdated && hospital) {
    events.push({
      key: "destination_updated",
      at: SIM_SCHEDULE.reassessAt,
      label: "Receiving hospital updated.",
      detail: hospital.name,
      tone: "warning",
      title: "Your receiving hospital has been updated",
      body: `Your receiving hospital has been updated. Your ambulance is now heading to ${hospital.name}.`,
    });
  }
  events.push(
    {
      key: "arriving",
      at: SIM_SCHEDULE.arrivingAt,
      label: "Ambulance approaching pickup location.",
      tone: "success",
      title: "Ambulance arriving",
      body: "The ambulance is approaching your location. Please keep your phone nearby.",
    },
    {
      key: "picked_up",
      at: SIM_SCHEDULE.pickedUpAt,
      label: "Patient picked up.",
      tone: "success",
      title: "Patient picked up",
      body: "The simulated ambulance has reached your location and picked up the patient.",
    },
    {
      key: "en_route_hospital",
      at: SIM_SCHEDULE.enRouteHospitalAt,
      label: "En route to hospital.",
      detail: hospital ? hospital.name : undefined,
      tone: "success",
      title: "En route to hospital",
      body: hospital
        ? `The ambulance is heading to ${hospital.name}.`
        : "The ambulance is heading to the receiving hospital.",
    },
    {
      key: "handed_over",
      at: SIM_SCHEDULE.handoverAt,
      label: "Patient handed over at hospital.",
      detail: hospital ? hospital.name : undefined,
      tone: "success",
      title: "Patient handed over",
      body: hospital
        ? `The patient has been handed over at ${hospital.name}.`
        : "The patient has been handed over to the hospital team.",
    },
  );

  const visibleEvents = events.filter((e) => t >= e.at);
  const activeEventKey = visibleEvents[visibleEvents.length - 1]?.key;
  const timeline: TimelineEntry[] = visibleEvents.map((e) => ({
    key: e.key,
    label: e.label,
    detail: e.detail,
    at: eventAt(record, e.at),
    done: true,
    active: e.key === activeEventKey,
  }));
  const notifications: PatientNotification[] = visibleEvents.map((e) => ({
    id: e.key,
    at: eventAt(record, e.at),
    tone: e.tone,
    title: e.title,
    body: e.body,
  }));

  const statusDetail = (() => {
    switch (status) {
      case "RECEIVED":
        return "Your emergency request has been recorded. Dispatch is being notified.";
      case "ASSIGNING":
        return "Dispatch is finding the nearest available simulated ambulance.";
      case "ASSIGNED":
        return `Ambulance ${ambulance.code} is assigned and preparing to leave.`;
      case "EN_ROUTE_TO_SCENE":
        return `Ambulance ${ambulance.code} is on the way. ETA ${etaMinutes ?? "a few"} min. Please stay at your location.`;
      case "ARRIVING":
        return `Ambulance ${ambulance.code} is arriving at your location. Please keep your phone nearby.`;
      case "PATIENT_PICKED_UP":
        return "Patient picked up. Preparing to leave for the hospital.";
      case "EN_ROUTE_TO_HOSPITAL":
        return hospital
          ? `En route to ${hospital.name}. ETA ${etaMinutes ?? "a few"} min.`
          : "En route to the receiving hospital.";
      case "HANDED_OVER":
        return "The patient has been handed over to the hospital team.";
      default:
        return "";
    }
  })();

  const trackedAmbulance: TrackedAmbulance = {
    id: ambulance.id,
    code: ambulance.code,
    registration: simulatedRegistration(ambulance.code),
    category: categoryInfo.category,
    categoryLabel: categoryInfo.label,
    status,
    statusLabel: STATUS_LABEL[status],
    crew: "Simulated crew · 2 paramedics (no personal details shared)",
    lat: position.lat,
    lon: position.lon,
    heading: position.heading,
    etaMinutes,
    etaAt,
    lastUpdateAt: now,
    source: "simulated",
  };

  return {
    ...base,
    status,
    statusLabel: STATUS_LABEL[status],
    statusDetail,
    activeStage,
    ambulance: trackedAmbulance,
    hospital,
    route: {
      leg,
      geometry,
      simulatedGeometry: plan.routeSimulated,
      provider: plan.routeProvider,
    },
    ambulancePosition: { lat: position.lat, lon: position.lon, heading: position.heading },
    timeline,
    notifications,
    latestNotification: notifications[notifications.length - 1] ?? null,
  };
}

export function activeStageIndex(stage: TrackingStageKey): number {
  return STAGE_ORDER.indexOf(stage);
}

export const URGENCY_COLOR: Record<UrgencyLevel, string> = {
  critical: "#f43f5e",
  high: "#f59e0b",
  moderate: "#38bdf8",
  low: "#22c55e",
};
