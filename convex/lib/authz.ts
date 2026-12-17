import { getAuthUserId } from "@convex-dev/auth/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

export type Ctx = QueryCtx | MutationCtx;

export type AppRole =
  | "super_admin"
  | "dispatcher"
  | "ambulance_crew"
  | "hospital_admin"
  | "hospital_emergency_team"
  | "family";

export type SessionUser = {
  userId: string;
  profile: Doc<"profiles"> | null;
  roles: AppRole[];
  hospitalIds: Id<"hospitals">[];
  ambulanceIds: Id<"ambulances">[];
  isActive: boolean;
  isDemo: boolean;
  primaryRole: AppRole | null;
};

const ROLE_ORDER: AppRole[] = [
  "super_admin",
  "dispatcher",
  "hospital_admin",
  "hospital_emergency_team",
  "ambulance_crew",
  "family",
];

export async function currentUser(ctx: Ctx): Promise<SessionUser | null> {
  const userId = await getAuthUserId(ctx);
  if (!userId) return null;

  const [profile, roleRows, hospitalRows, crewRows] = await Promise.all([
    ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique(),
    ctx.db
      .query("userRoles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect(),
    ctx.db
      .query("hospitalUsers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect(),
    ctx.db
      .query("ambulanceCrews")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect(),
  ]);

  const roles = roleRows.map((r) => r.role as AppRole);
  const primaryRole = ROLE_ORDER.find((r) => roles.includes(r)) ?? null;

  return {
    userId,
    profile,
    roles,
    hospitalIds: hospitalRows.map((h) => h.hospitalId),
    ambulanceIds: crewRows.filter((c) => c.isActive).map((c) => c.ambulanceId),
    isActive: profile ? profile.isActive : true,
    isDemo: Boolean(profile?.isDemo),
    primaryRole,
  };
}

export function isStaff(user: SessionUser): boolean {
  return user.isActive && user.roles.some((r) => r !== "family");
}

export function isDispatch(user: SessionUser): boolean {
  return (
    user.isActive &&
    (user.roles.includes("super_admin") || user.roles.includes("dispatcher"))
  );
}

export function isHospitalUser(user: SessionUser): boolean {
  return (
    user.isActive &&
    (user.roles.includes("hospital_admin") ||
      user.roles.includes("hospital_emergency_team"))
  );
}

export function isCrew(user: SessionUser): boolean {
  return user.isActive && user.roles.includes("ambulance_crew");
}

export function isHospitalUserOf(user: SessionUser, hospitalId: Id<"hospitals">): boolean {
  return (
    user.isActive &&
    (user.roles.includes("hospital_admin") ||
      user.roles.includes("hospital_emergency_team")) &&
    user.hospitalIds.some((h) => h === hospitalId)
  );
}

export async function requireUser(ctx: Ctx): Promise<SessionUser> {
  const user = await currentUser(ctx);
  if (!user) throw new Error("Not authenticated");
  return user;
}

export async function requireStaff(ctx: Ctx): Promise<SessionUser> {
  const user = await requireUser(ctx);
  if (!isStaff(user)) throw new Error("Not authorized");
  return user;
}

export async function requireDispatch(ctx: Ctx): Promise<SessionUser> {
  const user = await requireUser(ctx);
  if (!isDispatch(user)) {
    throw new Error("Only dispatch staff can perform this action");
  }
  return user;
}

export async function canViewCase(
  ctx: Ctx,
  user: SessionUser,
  caseId: Id<"emergencyCases">,
): Promise<boolean> {
  if (isDispatch(user)) return true;
  const c = await ctx.db.get(caseId);
  if (!c) return false;

  if (
    c.destinationHospitalId &&
    user.roles.some(
      (r) => r === "hospital_admin" || r === "hospital_emergency_team",
    ) &&
    user.hospitalIds.some((h) => h === c.destinationHospitalId)
  ) {
    return true;
  }

  const incoming = await ctx.db
    .query("hospitalIncomingCases")
    .withIndex("by_case", (q) => q.eq("caseId", caseId))
    .collect();
  if (
    incoming.some(
      (i) =>
        user.hospitalIds.includes(i.hospitalId) &&
        (user.roles.includes("hospital_admin") ||
          user.roles.includes("hospital_emergency_team")),
    )
  ) {
    return true;
  }

  const assignments = await ctx.db
    .query("ambulanceAssignments")
    .withIndex("by_case", (q) => q.eq("caseId", caseId))
    .collect();
  return assignments.some(
    (a) =>
      user.ambulanceIds.includes(a.ambulanceId) &&
      ["pending_acceptance", "accepted", "completed"].includes(a.status) &&
      user.roles.includes("ambulance_crew"),
  );
}

export async function canViewPatientIdentity(
  ctx: Ctx,
  user: SessionUser,
  caseId: Id<"emergencyCases">,
): Promise<boolean> {
  if (isDispatch(user)) return true;
  if (user.roles.includes("ambulance_crew")) {
    const assignments = await ctx.db
      .query("ambulanceAssignments")
      .withIndex("by_case", (q) => q.eq("caseId", caseId))
      .collect();
    if (
      assignments.some(
        (a) =>
          user.ambulanceIds.includes(a.ambulanceId) &&
          ["pending_acceptance", "accepted"].includes(a.status),
      )
    ) {
      return true;
    }
  }
  if (
    user.roles.includes("hospital_admin") ||
    user.roles.includes("hospital_emergency_team")
  ) {
    const assignments = await ctx.db
      .query("emergencyAssignments")
      .withIndex("by_case", (q) => q.eq("caseId", caseId))
      .collect();
    return assignments.some(
      (a) =>
        user.hospitalIds.includes(a.hospitalId) &&
        ["confirmed", "completed"].includes(a.status),
    );
  }
  return false;
}

export async function actorLabel(ctx: Ctx, user: SessionUser | null): Promise<string> {
  if (!user) return "System";
  const name = user.profile?.fullName ?? user.profile?.email ?? "Unknown user";
  return user.primaryRole
    ? `${name} (${user.primaryRole.replace(/_/g, " ")})`
    : name;
}
