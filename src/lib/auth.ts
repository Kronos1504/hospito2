import "server-only";
import { api } from "@convex/_generated/api";
import { serverQuery } from "@/lib/convex/server";

export type AppRole =
  | "super_admin"
  | "dispatcher"
  | "ambulance_crew"
  | "hospital_admin"
  | "hospital_emergency_team"
  | "family";

export type SessionUser = {
  id: string;
  email: string | null;
  fullName: string | null;
  roles: AppRole[];
  primaryRole: AppRole | null;
  hospitalIds: string[];
  ambulanceIds: string[];
  isDemo: boolean;
};

/**
 * Data Access Layer. The single place the app reads the session and roles.
 * Roles come from the database (userRoles), never from a client value.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const user = await serverQuery(api.users.session, {});
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: user.roles as AppRole[],
      primaryRole: user.primaryRole as AppRole | null,
      hospitalIds: user.hospitalIds,
      ambulanceIds: user.ambulanceIds,
      isDemo: user.isDemo,
    };
  } catch {
    return null;
  }
}

/** Where a role lands after sign-in. */
export function homeForRole(role: AppRole | null): string {
  switch (role) {
    case "super_admin": return "/administration";
    case "dispatcher": return "/dashboard";
    case "ambulance_crew": return "/crew";
    case "hospital_admin": return "/hospitals";
    case "hospital_emergency_team": return "/pre-alerts";
    case "family": return "/public#track";
    default: return "/public";
  }
}

export function canDispatch(roles: AppRole[]) {
  return roles.includes("super_admin") || roles.includes("dispatcher");
}

export function canManageHospital(roles: AppRole[]) {
  return roles.includes("super_admin") || roles.includes("hospital_admin") || roles.includes("hospital_emergency_team");
}

export function isStaff(roles: AppRole[]) {
  return roles.some((r) => r !== "family");
}
