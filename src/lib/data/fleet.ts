import "server-only";
import { api } from "@convex/_generated/api";
import { serverQuery } from "@/lib/convex/server";

export type FleetVehicle = {
  id: string;
  callSign: string;
  registration: string | null;
  category: string;
  status: string;
  statusNote: string | null;
  baseName: string | null;
  gpsStatus: string;
  lastLocationAt: string | null;
  lastLocationSource: string | null;
  accuracy: number | null;
  lat: number | null;
  lon: number | null;
  operator: string | null;
  crew: Array<{ name: string; role: string; phone: string | null }>;
  currentCaseId: string | null;
  currentCaseNumber: string | null;
  destination: string | null;
  equipment: string[];
};

export async function getFleet(): Promise<FleetVehicle[]> {
  return (await serverQuery(api.fleet.list, {})) as FleetVehicle[];
}

export type PreAlertInboxRow = {
  id: string;
  caseId: string;
  caseNumber: string;
  category: string;
  acuity: string;
  status: string;
  hospitalId: string;
  hospitalName: string;
  etaAt: string | null;
  previousEtaAt: string | null;
  etaUpdatedAt: string | null;
  createdAt: string;
  acknowledgedAt: string | null;
  acceptedAt: string | null;
  preparingAt: string | null;
  readyAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  requiredFacilities: string[];
  requiredSpecialists: string[];
  ambulanceCallSign: string | null;
  clinicalSummary: string | null;
  caseStatus: string;
};

export async function getPreAlerts(): Promise<PreAlertInboxRow[]> {
  return (await serverQuery(api.fleet.preAlerts, {})) as PreAlertInboxRow[];
}
