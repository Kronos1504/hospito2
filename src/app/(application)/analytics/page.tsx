import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, canDispatch, canManageHospital, homeForRole } from "@/lib/auth";
import { getAnalytics } from "@/lib/data/analytics";
import { getWards } from "@/lib/data/cases";
import { api } from "@convex/_generated/api";
import { serverQuery } from "@/lib/convex/server";
import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";
import { Skeleton } from "@/components/ui";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "Analytics" };


type Search = Promise<Record<string, string | string[] | undefined>>;

async function Body({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const pick = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const now = new Date();
  const defaultFrom = new Date(now.getTime() - 30 * 24 * 3600 * 1000);

  const filters = {
    from: pick("from") || defaultFrom.toISOString(),
    to: pick("to") || now.toISOString(),
    category: pick("category") || "all",
    ward: pick("ward") || "all",
    hospitalId: pick("hospital") || "all",
    status: pick("status") || "all",
  };

  const [hospitals, wards, data] = await Promise.all([
    serverQuery(api.hospitals.names, {}),
    getWards(),
    getAnalytics(filters),
  ]);

  return <AnalyticsWorkspace data={data} wards={wards} hospitals={hospitals} />;
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Search }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canDispatch(user.roles) && !canManageHospital(user.roles)) {
    redirect(homeForRole(user.primaryRole));
  }

  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}
