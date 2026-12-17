import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, canDispatch, canManageHospital, homeForRole } from "@/lib/auth";
import { getPreAlerts } from "@/lib/data/fleet";
import { PreAlertInbox } from "@/components/prealerts/prealert-inbox";
import { Skeleton } from "@/components/ui";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "Pre-alerts" };


async function Body({ canRespond }: { canRespond: boolean }) {
  const rows = await getPreAlerts();
  return <PreAlertInbox rows={rows} canRespond={canRespond} nowIso={new Date().toISOString()} />;
}

export default async function PreAlertsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canDispatch(user.roles) && !canManageHospital(user.roles)) {
    redirect(homeForRole(user.primaryRole));
  }

  // Only the receiving hospital can respond; dispatch and super admins can view only.
  const canRespond = user.roles.some(
    (r) => r === "hospital_admin" || r === "hospital_emergency_team",
  );

  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Body canRespond={canRespond} />
    </Suspense>
  );
}
