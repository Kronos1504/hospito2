import { connection } from "next/server";
import { api } from "@convex/_generated/api";
import { publicQuery } from "@/lib/convex/server";
import { buildPublicDashboard, type DashboardSnapshot } from "@/lib/public-dashboard";
import { PublicDashboard } from "@/components/public/dashboard/public-dashboard";

// Live network state is read per request; a static snapshot would go stale.
export const instant = false;

export const metadata = {
  title: "Mumbai Emergency Network",
  description:
    "A public, read-only overview of Mumbai's emergency-response network: hospital availability, ambulance activity, active emergencies, analytics and recent network activity. Demonstration data is simulated.",
};

export default async function PublicNetworkPage() {
  await connection();
  let snapshot: DashboardSnapshot | null = null;
  try {
    snapshot = (await publicQuery(api.hospitals.publicNetwork, {})) as unknown as DashboardSnapshot;
  } catch {
    snapshot = null;
  }
  const data = buildPublicDashboard(snapshot);
  return <PublicDashboard data={data} />;
}
