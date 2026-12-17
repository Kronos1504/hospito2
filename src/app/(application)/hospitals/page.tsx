import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, canDispatch, canManageHospital, homeForRole } from "@/lib/auth";
import { getHospitals } from "@/lib/data/hospitals";
import { HospitalNetwork } from "@/components/hospitals/hospital-network";
import { Skeleton } from "@/components/ui";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "Hospital readiness" };


async function Body() {
  const hospitals = await getHospitals();
  return <HospitalNetwork hospitals={hospitals} nowIso={new Date().toISOString()} />;
}

export default async function HospitalsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canDispatch(user.roles) && !canManageHospital(user.roles)) {
    redirect(homeForRole(user.primaryRole));
  }

  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Body />
    </Suspense>
  );
}
