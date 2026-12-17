import "server-only";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { serverQuery } from "@/lib/convex/server";

export type HospitalSummary = {
  id: string;
  name: string;
  shortName: string | null;
  wardCode: string | null;
  locality: string | null;
  type: string;
  receivingStatus: string;
  receivingStatusProvenance: string;
  receivingUpdatedAt: string | null;
  feedType: string;
  verification: string;
  readiness: string;
  confidence: string;
  essentialFailures: number;
  essentialUnknown: number;
  icuAvailable: number | null;
  icuTotal: number | null;
  lastReportedAt: string | null;
  lat: number | null;
  lon: number | null;
  incomingCount: number;
};

export async function getHospitals(): Promise<HospitalSummary[]> {
  return (await serverQuery(api.hospitals.list, {})) as HospitalSummary[];
}

export type HospitalProfile = {
  hospital: {
    id: string;
    name: string;
    shortName: string | null;
    address: string | null;
    wardCode: string | null;
    locality: string | null;
    type: string;
    typeProvenance: string;
    phone: string | null;
    receivingStatus: string;
    receivingNote: string | null;
    receivingProvenance: string;
    receivingUpdatedAt: string | null;
    feedType: string;
    simFeedState: string;
    verification: string;
    freshnessMinutes: number;
    sourceName: string | null;
    sourceRef: string | null;
    sourceRetrievedAt: string | null;
    lat: number | null;
    lon: number | null;
  };
  readiness: {
    level: string;
    confidence: string;
    receivingFresh: boolean;
    lastReportedAt: string | null;
    essentialFailures: number;
    essentialUnknown: number;
    desirableFailures: number;
    items: Array<{
      key: string; level: string; kind: string; verdict: string; reason: string | null;
      provenance: string; verified: boolean; reported_at: string | null; available: number | null; total: number | null;
    }>;
  } | null;
  capabilities: Array<{ key: string; label: string; status: string; provenance: string; verified: boolean; reportedAt: string | null; note: string | null }>;
  resources: Array<{ key: string; label: string; available: number | null; total: number | null; provenance: string; verified: boolean; reportedAt: string | null }>;
  specialists: Array<{ key: string; label: string; status: string; provenance: string; verified: boolean; reportedAt: string | null; onDuty: number | null }>;
  equipment: Array<{ key: string; label: string; status: string; provenance: string; verified: boolean; reportedAt: string | null; available: number | null }>;
  incoming: Array<{ caseId: string; caseNumber: string; category: string; status: string; etaAt: string | null; preAlertStatus: string | null }>;
  history: Array<{ id: number; itemKey: string; table: string; oldValue: unknown; newValue: unknown; changedBy: string | null; changedAt: string; reason: string | null }>;
  snapshots: Array<{ capturedAt: string; level: string; icuAvailable: number | null; specialists: number | null }>;
  canEdit: boolean;
};

export async function getHospitalProfile(hospitalId: string): Promise<HospitalProfile | null> {
  const profile = await serverQuery(api.hospitals.profile, {
    hospitalId: hospitalId as Id<"hospitals">,
  });
  if (!profile) return null;
  return {
    ...profile,
    readiness: profile.readiness
      ? {
          level: profile.readiness.level,
          confidence: profile.readiness.confidence,
          receivingFresh: profile.readiness.receiving_fresh,
          lastReportedAt: profile.readiness.last_reported_at,
          essentialFailures: profile.readiness.essential_failures,
          essentialUnknown: profile.readiness.essential_unknown,
          desirableFailures: profile.readiness.desirable_failures,
          items: profile.readiness.items,
        }
      : null,
  } as HospitalProfile;
}
