import { Suspense } from "react";
import { redirect } from "next/navigation";
import { canDispatch, getSessionUser, homeForRole } from "@/lib/auth";
import { getCrewAssignment } from "@/lib/data/cases";
import { CrewConsole } from "@/components/crew/crew-console";
import { Skeleton } from "@/components/ui";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "My assignment" };


async function Body() {
  const data = await getCrewAssignment();
  return <CrewConsole data={data as never} />;
}

export default async function CrewPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("ambulance_crew") && !canDispatch(user.roles)) {
    redirect(homeForRole(user.primaryRole));
  }

  return (
    <Suspense fallback={<Skeleton className="mx-auto h-[500px] w-full max-w-md" />}>
      <Body />
    </Suspense>
  );
}
