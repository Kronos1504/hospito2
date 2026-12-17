import { redirect } from "next/navigation";
import { getSessionUser, homeForRole } from "@/lib/auth";

export const instant = false;

/** Resolves the correct landing page for an already signed-in user. */
export default async function AuthContinuePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  redirect(homeForRole(user.primaryRole));
}
