import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, canDispatch, homeForRole } from "@/lib/auth";
import { api } from "@convex/_generated/api";
import { serverQuery } from "@/lib/convex/server";
import { RoutingWorkspace } from "@/components/routing/routing-workspace";
import { getLiveIncidents } from "@/lib/traffic";
import { getEtaConditions } from "@/lib/conditions";
import { hasLiveTraffic } from "@/lib/providers";
import { Skeleton } from "@/components/ui";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "Routing & hazards" };


async function Body({ canReport }: { canReport: boolean }) {
  const trafficAware = hasLiveTraffic();
  const [{ hazards, corridors }, liveIncidents, conditions] = await Promise.all([
    serverQuery(api.hazards.list, {}),
    getLiveIncidents(),
    getEtaConditions(trafficAware),
  ]);

  return (
    <RoutingWorkspace
      hazards={[...liveIncidents, ...hazards]}
      corridors={corridors}
      canReport={canReport}
      nowIso={new Date().toISOString()}
      trafficAware={trafficAware}
      conditions={{
        applied: conditions.applied,
        notes: conditions.notes,
        peakLabel: conditions.peak.label,
        weatherLabel: conditions.weather.label,
        rainfallMm: conditions.weather.rainfallMm,
        source: conditions.weather.source,
      }}
    />
  );
}

export default async function RoutingPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canDispatch(user.roles) && !user.roles.includes("ambulance_crew")) {
    redirect(homeForRole(user.primaryRole));
  }

  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Body canReport={canDispatch(user.roles) || user.roles.includes("ambulance_crew")} />
    </Suspense>
  );
}
