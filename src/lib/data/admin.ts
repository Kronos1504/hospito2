import "server-only";
import { api } from "@convex/_generated/api";
import { serverQuery } from "@/lib/convex/server";

export type AdminData = {
  users: Array<{
    id: string;
    userId: string;
    email: string | null;
    fullName: string | null;
    roles: string[];
    isActive: boolean;
    isDemo: boolean;
    organization: string | null;
    hospital: string | null;
    createdAt: string;
  }>;
  organizations: Array<{ id: string; name: string; type: string; isSimulated: boolean }>;
  integrations: Array<{
    key: string;
    name: string;
    category: string;
    provider: string | null;
    status: string;
    lastSuccessAt: string | null;
    lastAttemptAt: string | null;
    lastError: string | null;
    notes: string | null;
  }>;
  audit: Array<{
    id: number;
    actorLabel: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    caseId: string | null;
    createdAt: string;
    before: unknown;
    after: unknown;
  }>;
  settings: Array<{ key: string; value: unknown; description: string | null; updatedBy: string | null; updatedAt: string }>;
  counts: {
    hospitals: number;
    ambulances: number;
    cases: number;
    users: number;
    hazards: number;
    preAlerts: number;
  };
  requirementTemplates: Array<{
    category: string;
    capabilityKey: string;
    level: string;
    min: number;
    validationStatus: string;
    validatedBy: string | null;
    validatedAt: string | null;
    updatedBy: string | null;
    updatedAt: string;
    rationale: string | null;
  }>;
};

export async function getAdminData(): Promise<AdminData> {
  return (await serverQuery(api.users.adminData, {})) as AdminData;
}
