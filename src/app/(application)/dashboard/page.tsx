import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, canDispatch, homeForRole } from "@/lib/auth";
import { getDashboardData } from "@/lib/data/dashboard";
import { getPublicConfig } from "@/lib/config";
import { hasLiveTraffic } from "@/lib/providers";
import { CommandCenter } from "@/components/dashboard/command-center";
import { Skeleton } from "@/components/ui";

export const metadata = { title: "Command Center" };

/**
 * Everything that touches the session or the database lives inside the Suspense
 * boundary, so the route can render its shell immediately and stream the
 * authenticated content. Reading cookies at the page top level would block the
 * whole route.
 */
async function GuardedDashboard() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canDispatch(user.roles)) redirect(homeForRole(user.primaryRole));

  const [data, { city }] = await Promise.all([
    getDashboardData(),
    getPublicConfig(),
  ]);
  return (
    <CommandCenter
      data={data}
      trafficAware={hasLiveTraffic()}
      cityName={city.name}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <GuardedDashboard />
    </Suspense>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-20 w-full" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Skeleton className="h-[520px]" />
        <Skeleton className="h-[520px]" />
      </div>
    </div>
  );
}
