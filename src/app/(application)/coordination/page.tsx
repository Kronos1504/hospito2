import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, canDispatch, homeForRole } from "@/lib/auth";
import { CoordinationWorkspace } from "@/components/coordination/coordination-workspace";
import { Skeleton } from "@/components/ui";

export const instant = false;
export const metadata = { title: "Agency coordination" };

async function Guarded() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canDispatch(user.roles)) redirect(homeForRole(user.primaryRole));
  return <CoordinationWorkspace />;
}

export default function CoordinationPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Guarded />
    </Suspense>
  );
}
