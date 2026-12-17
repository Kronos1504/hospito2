import "server-only";
import { connection } from "next/server";
import { api } from "@convex/_generated/api";
import { serverQuery } from "@/lib/convex/server";

export type Kpi = {
  key: string;
  label: string;
  value: number | null;
  unit?: string;
  window: string;
  comparison: { label: string; delta: number | null } | null;
  hint: string;
  href: string;
};

export type ActivityItem = {
  id: string;
  caseId: string;
  caseNumber: string;
  eventType: string;
  actorLabel: string | null;
  createdAt: string;
  fromStatus: string | null;
  toStatus: string | null;
};

export type AlertItem = {
  id: string;
  kind: "no_confirmation" | "capacity" | "stale" | "blocked" | "delayed";
  severity: "critical" | "warning";
  title: string;
  detail: string;
  caseId?: string;
  hospitalId?: string;
  href: string;
  at: string;
};

export type DashboardData = {
  kpis: Kpi[];
  activeCases: Array<{
    id: string;
    caseNumber: string;
    category: string;
    status: string;
    acuity: string;
    wardCode: string | null;
    locality: string | null;
    createdAt: string;
    hospitalName: string | null;
    ambulanceCallSign: string | null;
    etaAt: string | null;
    lat: number | null;
    lon: number | null;
  }>;
  hospitals: Array<{
    id: string;
    name: string;
    shortName: string | null;
    wardCode: string | null;
    locality: string | null;
    type: string;
    receivingStatus: string;
    readiness: string;
    confidence: string;
    icuAvailable: number | null;
    icuTotal: number | null;
    lastReportedAt: string | null;
    lat: number;
    lon: number;
  }>;
  ambulances: Array<{
    id: string;
    callSign: string;
    status: string;
    category: string;
    gpsStatus: string;
    lastLocationAt: string | null;
    lat: number | null;
    lon: number | null;
    baseName: string | null;
    currentCaseId: string | null;
  }>;
  activity: ActivityItem[];
  alerts: AlertItem[];
  charts: {
    byHour: Array<{ hour: string; count: number }>;
    byCategory: Array<{ category: string; count: number }>;
    byWard: Array<{ ward: string; count: number }>;
    readiness: Array<{ level: string; count: number }>;
    fleet: Array<{ status: string; count: number }>;
  };
  generatedAt: string;
};

export async function getDashboardData(): Promise<DashboardData> {
  // Request-time work: the clock is read here, not during a component render.
  await connection();
  return (await serverQuery(api.dashboard.overview, {})) as DashboardData;
}
