import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, isStaff, homeForRole } from "@/lib/auth";
import { getCases, getWards } from "@/lib/data/cases";
import { CaseTable } from "@/components/tracking/case-table";
import { Skeleton } from "@/components/ui";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "Case tracking" };


type Search = Promise<Record<string, string | string[] | undefined>>;

async function Body({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const pick = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const initial = {
    q: pick("q"),
    category: pick("category") || "all",
    status: pick("status") || "all",
    ward: pick("ward") || "all",
    from: pick("from"),
    to: pick("to"),
  };

  const [rows, wards] = await Promise.all([
    getCases({
      q: initial.q || undefined,
      category: initial.category,
      status: initial.status,
      ward: initial.ward,
      from: initial.from ? new Date(initial.from).toISOString() : undefined,
      to: initial.to ? new Date(`${initial.to}T23:59:59`).toISOString() : undefined,
    }),
    getWards(),
  ]);

  return <CaseTable rows={rows} wards={wards} initial={initial} />;
}

export default async function CaseTrackingPage({ searchParams }: { searchParams: Search }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!isStaff(user.roles)) redirect(homeForRole(user.primaryRole));

  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}
