import { Suspense } from "react";

import { notFound, redirect } from "next/navigation";
import { getSessionUser, canDispatch } from "@/lib/auth";
import {
  getCaseDetail, getCaseRequirements, getCaseTimeline, getCaseRoutes,
  getCasePreAlerts, getCaseAssignments, getAvailableAmbulances,
  getCaseVitals, getCaseFamilyLinks, getCaseMatchingRuns,
} from "@/lib/data/case";
import { matchHospitals } from "@/lib/matching";
import { ambulanceSceneEtas } from "@/lib/ambulance-eta";
import { CaseWorkspace } from "@/components/emergency/case-workspace";
import { Skeleton } from "@/components/ui";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { serverQuery } from "@/lib/convex/server";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "Emergency case" };

async function CaseBody({ caseId }: { caseId: string }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const detail = await getCaseDetail(caseId);
  if (!detail) notFound();
  const canDispatchUser = canDispatch(user.roles);
  const canHospitalUser =
    (user.roles.includes("hospital_admin") ||
      user.roles.includes("hospital_emergency_team")) &&
    Boolean(detail.destinationHospitalId) &&
    user.hospitalIds.includes(detail.destinationHospitalId ?? "");

  const [requirements, timeline, routes, preAlerts, assignments, ambulances, vitals, familyLinks, matchingRuns] = await Promise.all([
    getCaseRequirements(caseId),
    getCaseTimeline(caseId),
    getCaseRoutes(caseId),
    getCasePreAlerts(caseId),
    getCaseAssignments(caseId),
    canDispatchUser ? getAvailableAmbulances() : Promise.resolve([]),
    getCaseVitals(caseId),
    canDispatchUser ? getCaseFamilyLinks(caseId) : Promise.resolve([]),
    getCaseMatchingRuns(caseId),
  ]);

  // Matching runs live for open cases; closed cases show their recorded decisions.
  const isOpen = !["CLOSED", "CANCELLED"].includes(detail.status);
  // Ambulance scene ETAs come from one free-provider matrix call (traffic-aware
  // when TomTom or Mapbox is configured, road network otherwise).
  const [match, ambulanceEtas] = await Promise.all([
    isOpen
      ? matchHospitals(caseId, { radiusM: 12000, limit: 10, withGeometry: true }).catch(() => null)
      : Promise.resolve(null),
    canDispatchUser && detail.lat !== null && detail.lon !== null
      ? ambulanceSceneEtas({ lat: detail.lat, lon: detail.lon }, ambulances)
      : Promise.resolve(null),
  ]);

  // Hospital name for the pre-alert panel
  let hospitalName: string | null = null;
  if (detail.destinationHospitalId) {
    hospitalName = await serverQuery(api.cases.destinationName, {
      hospitalId: detail.destinationHospitalId as Id<"hospitals">,
    });
  }

  return (
    <CaseWorkspace
      detail={detail}
      requirements={requirements}
      timeline={timeline as never}
      routes={routes}
      vitals={vitals}
      familyLinks={familyLinks}
      matchingRuns={matchingRuns as never}
      preAlerts={preAlerts as never}
      hospitalAssignments={assignments.hospitalAssignments as never}
      ambulanceAssignments={assignments.ambulanceAssignments as never}
      handoff={assignments.handoff as never}
      ambulances={ambulances}
      ambulanceEtas={ambulanceEtas}
      canDispatch={canDispatchUser}
      canHospital={canHospitalUser}
      hospitalName={hospitalName}
      match={match}
      nowIso={new Date().toISOString()}
    />
  );
}

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <CaseBody caseId={id} />
    </Suspense>
  );
}
