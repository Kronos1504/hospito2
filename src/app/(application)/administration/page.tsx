import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, homeForRole } from "@/lib/auth";
import { getAdminData } from "@/lib/data/admin";
import { AdminWorkspace } from "@/components/admin/admin-workspace";
import { Skeleton } from "@/components/ui";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "Administration" };


async function Body() {
  const data = await getAdminData();
  return <AdminWorkspace data={data} />;
}

export default async function AdministrationPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("super_admin")) redirect(homeForRole(user.primaryRole));

  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Body />
    </Suspense>
  );
}
