import { redirect } from "next/navigation";



// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

/** Case detail lives in the emergency workspace; keep one canonical URL. */
export default async function CaseTrackingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/emergencies/${id}`);
}
