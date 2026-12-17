import { redirect } from "next/navigation";
import { getSessionUser, canDispatch, homeForRole } from "@/lib/auth";
import { getRequirementTemplate } from "@/lib/data/intake";
import { IntakeWizard } from "@/components/emergency/intake-wizard";
import { DEMO_SCENARIO, EMERGENCY_CATEGORIES, type EmergencyCategory } from "@/lib/domain";


// Authenticated, per-request screen: blocking is correct here.
export const instant = false;

export const metadata = { title: "New emergency" };


export default async function NewEmergencyPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canDispatch(user.roles)) redirect(homeForRole(user.primaryRole));

  // Pre-load every category template so switching category is instant.
  const templates = await Promise.all(
    EMERGENCY_CATEGORIES.map(async (c) => [c.key, await getRequirementTemplate(c.key)] as const),
  );
  const initialRequirements = Object.fromEntries(templates) as Record<
    EmergencyCategory,
    Awaited<ReturnType<typeof getRequirementTemplate>>
  >;

  return (
    <IntakeWizard
      initialRequirements={initialRequirements}
      demo={{
        lat: DEMO_SCENARIO.lat,
        lon: DEMO_SCENARIO.lon,
        address: DEMO_SCENARIO.address,
        locality: DEMO_SCENARIO.locality,
        category: DEMO_SCENARIO.category,
        description: DEMO_SCENARIO.description,
        symptoms: [...DEMO_SCENARIO.symptoms],
      }}
    />
  );
}
