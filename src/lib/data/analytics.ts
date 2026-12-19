import "server-only";
import { api } from "@convex/_generated/api";
import { serverQuery } from "@/lib/convex/server";

export type AnalyticsFilters = {
  from: string;
  to: string;
  category: string;
  ward: string;
  hospitalId: string;
  status: string;
};

export type AnalyticsData = {
  filters: AnalyticsFilters;
  totals: {
    cases: number;
    completed: number;
    cancelled: number;
    active: number;
    medianDispatchMin: number | null;
    medianSceneToHospitalMin: number | null;
    medianHandoffMin: number | null;
    acknowledgementMin: number | null;
    rejectionCount: number;
    routeChangeCount: number;
    matchingRunCount: number;
    matchedCaseCount: number;
    unmatchedCaseCount: number;
    casesWithoutMatchRun: number;
    routeSnapshotCount: number;
    routeSnapshotHazardCount: number;
    hazardDelayCount: number;
  };
  byDay: Array<{ day: string; count: number }>;
  byHour: Array<{ hour: string; count: number }>;
  byCategory: Array<{ category: string; count: number }>;
  byWard: Array<{ ward: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
  readiness: Array<{ level: string; count: number }>;
  rejections: Array<{ reason: string; count: number }>;
  fleet: Array<{ operator: string; total: number; available: number }>;
  dataQuality: { simulated: number; manual: number; real: number; unknown: number };
  wardCoverage: Array<{ ward: string; hospitals: number; cases: number }>;
  definitions: Array<{ metric: string; definition: string }>;
};

export async function getAnalytics(filters: AnalyticsFilters): Promise<AnalyticsData> {
  return (await serverQuery(api.analytics.overview, { filters })) as AnalyticsData;
}
