import "server-only";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { serverQuery } from "@/lib/convex/server";

export type CaseListRow = {
  id: string;
  caseNumber: string;
  category: string;
  status: string;
  acuity: string;
  wardCode: string | null;
  locality: string | null;
  address: string | null;
  createdAt: string;
  updatedAt: string;
  hospitalName: string | null;
  ambulanceCallSign: string | null;
  etaAt: string | null;
  provenance: string;
};

export type CaseFilters = {
  q?: string;
  category?: string;
  status?: string;
  ward?: string;
  hospitalId?: string;
  from?: string;
  to?: string;
  limit?: number;
};

export async function getCases(filters: CaseFilters): Promise<CaseListRow[]> {
  return (await serverQuery(api.cases.list, {
    filters: {
      q: filters.q,
      category: filters.category,
      status: filters.status,
      ward: filters.ward,
      hospitalId: filters.hospitalId as Id<"hospitals"> | undefined,
      from: filters.from,
      to: filters.to,
      limit: filters.limit,
    },
  })) as CaseListRow[];
}

export async function getWards() {
  return await serverQuery(api.cases.wards, {});
}

/** Crew view: the case assigned to this user's ambulance. */
export async function getCrewAssignment() {
  return await serverQuery(api.cases.crewAssignment, {});
}
