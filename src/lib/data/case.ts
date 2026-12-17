import "server-only";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { serverQuery } from "@/lib/convex/server";

export type CaseDetail = {
  id: string;
  caseNumber: string;
  status: string;
  previousStatus: string | null;
  category: string;
  acuity: string;
  address: string | null;
  landmark: string | null;
  wardCode: string | null;
  locality: string | null;
  locationConfirmed: boolean;
  ageYears: number | null;
  ageGroup: string;
  sex: string;
  description: string | null;
  symptoms: string[];
  observations: string | null;
  ambulanceRequirement: string | null;
  requirementsConfirmed: boolean;
  destinationHospitalId: string | null;
  destinationApprovedAt: string | null;
  currentAmbulanceId: string | null;
  etaAt: string | null;
  sceneEtaAt: string | null;
  etaUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reviewReason: string | null;
  cancelReason: string | null;
  provenance: string;
  isSimulated: boolean;
  canViewIdentity: boolean;
  milestones: Record<string, string | null>;
  lat: number | null;
  lon: number | null;
};

const id = (value: string) => value as Id<"emergencyCases">;

export async function getCaseDetail(caseId: string): Promise<CaseDetail | null> {
  return (await serverQuery(api.cases.detail, { caseId: id(caseId) })) as CaseDetail | null;
}

export type CaseRequirement = {
  key: string;
  label: string;
  kind: string;
  level: "essential" | "desirable";
  min: number;
  source: string;
  confirmed: boolean;
  rationale: string | null;
};

export async function getCaseRequirements(caseId: string): Promise<CaseRequirement[]> {
  return (await serverQuery(api.cases.requirements, {
    caseId: id(caseId),
  })) as CaseRequirement[];
}

export async function getCaseTimeline(caseId: string) {
  return await serverQuery(api.cases.timeline, { caseId: id(caseId) });
}

export async function getCaseRoutes(caseId: string) {
  return await serverQuery(api.cases.routes, { caseId: id(caseId) });
}

export async function getCasePreAlerts(caseId: string) {
  return await serverQuery(api.cases.preAlerts, { caseId: id(caseId) });
}

export async function getCaseAssignments(caseId: string) {
  return await serverQuery(api.cases.assignments, { caseId: id(caseId) });
}

export async function getAvailableAmbulances() {
  return await serverQuery(api.cases.availableAmbulances, {});
}

export type CaseVitalsRow = {
  id: string;
  recorded_at: string;
  recorded_by: string | null;
  recorded_by_label: string | null;
  entered_by_qualified: boolean;
  heart_rate: number | null;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  spo2: number | null;
  respiratory_rate: number | null;
  temperature_c: number | null;
  gcs: number | null;
  blood_glucose_mgdl: number | null;
  notes: string | null;
};

export async function getCaseVitals(caseId: string): Promise<CaseVitalsRow[]> {
  return (await serverQuery(api.cases.vitals, { caseId: id(caseId) })) as CaseVitalsRow[];
}

export type CaseFamilyLink = {
  id: string;
  label: string | null;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  last_viewed_at: string | null;
  view_count: number;
  status: "active" | "expired" | "revoked";
};

export async function getCaseFamilyLinks(caseId: string): Promise<CaseFamilyLink[]> {
  return (await serverQuery(api.lifecycle.familyLinks, {
    caseId: id(caseId),
  })) as CaseFamilyLink[];
}

export type CaseMatchingRun = {
  id: string;
  run_at: string;
  run_by: string | null;
  radius_m: number;
  routing_provider: string | null;
  candidates_count: number;
  eligible_count: number;
  recommended_hospital_id: string | null;
  recommended_hospital_name: string | null;
  result: unknown;
};

export async function getCaseMatchingRuns(caseId: string): Promise<CaseMatchingRun[]> {
  return (await serverQuery(api.cases.matchingRuns, {
    caseId: id(caseId),
  })) as CaseMatchingRun[];
}
