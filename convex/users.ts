import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireUser } from "./lib/authz";
import { logAudit } from "./lib/audit";
import type { Doc } from "./_generated/dataModel";

const roleValidator = v.union(
  v.literal("super_admin"),
  v.literal("dispatcher"),
  v.literal("ambulance_crew"),
  v.literal("hospital_admin"),
  v.literal("hospital_emergency_team"),
  v.literal("family"),
);

type AppRole = Doc<"userRoles">["role"];

async function requireSuperAdmin(ctx: Parameters<typeof requireUser>[0]) {
  const user = await requireUser(ctx);
  if (!user.roles.includes("super_admin") || !user.isActive) {
    throw new Error("Only a super administrator can perform this action");
  }
  return user;
}

export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => {
    return await ctx.db.insert("users", {});
  },
});

export const session = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return {
      id: user.userId,
      email: user.profile?.email ?? null,
      fullName: user.profile?.fullName ?? null,
      roles: user.roles,
      primaryRole: user.primaryRole,
      hospitalIds: user.hospitalIds,
      ambulanceIds: user.ambulanceIds,
      isDemo: user.isDemo,
    };
  },
});

export const pendingPreAlerts = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (user.hospitalIds.length === 0) return 0;
    let count = 0;
    for (const hospitalId of user.hospitalIds) {
      const rows = await ctx.db
        .query("preAlerts")
        .withIndex("by_hospital", (q) => q.eq("hospitalId", hospitalId))
        .collect();
      count += rows.filter((p) =>
        ["SENT", "DELIVERED", "ACKNOWLEDGED"].includes(p.status),
      ).length;
    }
    return count;
  },
});

export const adminData = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (!user.roles.includes("super_admin")) {
      throw new Error("Only a super administrator can view this");
    }

    const [profiles, roles, orgs, hospitalUsers, integrations, audit, settings, templates, hospitals, ambulances, cases, hazards, preAlerts] =
      await Promise.all([
        ctx.db.query("profiles").collect(),
        ctx.db.query("userRoles").collect(),
        ctx.db.query("organizations").collect(),
        ctx.db.query("hospitalUsers").collect(),
        ctx.db.query("integrations").collect(),
        ctx.db.query("auditLogs").withIndex("by_created").order("desc").take(60),
        ctx.db.query("platformSettings").collect(),
        ctx.db.query("requirementTemplates").collect(),
        ctx.db.query("hospitals").collect(),
        ctx.db.query("ambulances").collect(),
        ctx.db.query("emergencyCases").collect(),
        ctx.db.query("roadHazards").collect(),
        ctx.db.query("preAlerts").collect(),
      ]);

    const hospitalName = new Map(hospitals.map((h) => [h._id, h.name]));
    const orgName = new Map(orgs.map((o) => [o._id, o.name]));
    const userHospital = new Map(
      hospitalUsers.map((h) => [h.userId, hospitalName.get(h.hospitalId) ?? null]),
    );

    return {
      users: profiles.map((p) => ({
        id: p._id,
        userId: p.userId,
        email: p.email ?? null,
        fullName: p.fullName ?? null,
        roles: roles.filter((r) => r.userId === p.userId).map((r) => r.role),
        isActive: p.isActive,
        isDemo: p.isDemo,
        organization: p.organizationId
          ? orgName.get(p.organizationId) ?? null
          : null,
        hospital: userHospital.get(p.userId) ?? null,
        createdAt: new Date(p.createdAt).toISOString(),
      })),
      organizations: orgs.map((o) => ({
        id: o._id,
        name: o.name,
        type: o.orgType,
        isSimulated: o.isSimulated,
      })),
      integrations: integrations.map((i) => ({
        key: i.key,
        name: i.name,
        category: i.category,
        provider: i.provider ?? null,
        status: i.status,
        lastSuccessAt: i.lastSuccessAt ? new Date(i.lastSuccessAt).toISOString() : null,
        lastAttemptAt: i.lastAttemptAt ? new Date(i.lastAttemptAt).toISOString() : null,
        lastError: i.lastError ?? null,
        notes: i.notes ?? null,
      })),
      audit: audit.map((a) => ({
        id: a._id as unknown as number,
        actorLabel: a.actorLabel ?? null,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId ?? null,
        caseId: a.caseId ?? null,
        createdAt: new Date(a.createdAt).toISOString(),
        before: a.before ?? null,
        after: a.after ?? null,
      })),
      settings: settings.map((s) => ({
        key: s.key,
        value: s.value,
        description: s.description ?? null,
        updatedBy: s.updatedBy ?? null,
        updatedAt: new Date(s.updatedAt).toISOString(),
      })),
      counts: {
        hospitals: hospitals.length,
        ambulances: ambulances.length,
        cases: cases.length,
        users: profiles.length,
        hazards: hazards.length,
        preAlerts: preAlerts.length,
      },
      requirementTemplates: templates.map((t) => ({
        category: t.category,
        capabilityKey: t.capabilityKey,
        level: t.requirementLevel,
        min: t.minQuantity,
        validationStatus: t.validationStatus,
        validatedBy: t.validatedBy ?? null,
        validatedAt: t.validatedAt ? new Date(t.validatedAt).toISOString() : null,
        updatedBy: t.updatedBy ?? null,
        updatedAt: new Date(t.updatedAt).toISOString(),
        rationale: t.rationale ?? null,
      })),
    };
  },
});

export const setUserActive = mutation({
  args: {
    profileId: v.id("profiles"),
    isActive: v.boolean(),
  },
  handler: async (ctx, { profileId, isActive }) => {
    const admin = await requireSuperAdmin(ctx);
    const profile = await ctx.db.get(profileId);
    if (!profile) throw new Error("User not found");
    if (!isActive && profile.userId === admin.userId) {
      throw new Error("You cannot disable your own account");
    }
    if (!isActive) {
      const targetRoles = await ctx.db
        .query("userRoles")
        .withIndex("by_user", (q) => q.eq("userId", profile.userId))
        .collect();
      if (targetRoles.some((r) => r.role === "super_admin")) {
        const allProfiles = await ctx.db.query("profiles").collect();
        const allRoles = await ctx.db.query("userRoles").collect();
        const activeAdmins = allProfiles.filter(
          (p) =>
            p.isActive &&
            p.userId !== profile.userId &&
            allRoles.some(
              (r) => r.userId === p.userId && r.role === "super_admin",
            ),
        );
        if (activeAdmins.length === 0) {
          throw new Error("At least one active super administrator must remain");
        }
      }
    }
    const now = Date.now();
    await ctx.db.patch(profileId, { isActive, updatedAt: now });
    await logAudit(
      ctx,
      admin,
      "user.set_active",
      "profile",
      profileId,
      { is_active: profile.isActive },
      { is_active: isActive },
    );
    return { ok: true };
  },
});

export const setUserRoles = mutation({
  args: {
    profileId: v.id("profiles"),
    roles: v.array(roleValidator),
  },
  handler: async (ctx, { profileId, roles }) => {
    const admin = await requireSuperAdmin(ctx);
    const profile = await ctx.db.get(profileId);
    if (!profile) throw new Error("User not found");
    const nextRoles = Array.from(new Set(roles)) as AppRole[];
    if (nextRoles.length === 0) {
      throw new Error("A user must have at least one role");
    }
    const existing = await ctx.db
      .query("userRoles")
      .withIndex("by_user", (q) => q.eq("userId", profile.userId))
      .collect();
    const before = existing.map((r) => r.role);
    if (
      existing.some((r) => r.role === "super_admin") &&
      !nextRoles.includes("super_admin")
    ) {
      const allProfiles = await ctx.db.query("profiles").collect();
      const allRoles = await ctx.db.query("userRoles").collect();
      const otherAdmins = allProfiles.filter(
        (p) =>
          p.isActive &&
          p.userId !== profile.userId &&
          allRoles.some(
            (r) => r.userId === p.userId && r.role === "super_admin",
          ),
      );
      if (otherAdmins.length === 0) {
        throw new Error("At least one active super administrator must remain");
      }
    }
    if (profile.userId === admin.userId && !nextRoles.includes("super_admin")) {
      throw new Error("You cannot remove your own super administrator role");
    }
    const now = Date.now();
    for (const row of existing) await ctx.db.delete(row._id);
    for (const role of nextRoles) {
      await ctx.db.insert("userRoles", {
        userId: profile.userId,
        role,
        organizationId: profile.organizationId,
        createdAt: now,
      });
    }
    await ctx.db.patch(profileId, { updatedAt: now });
    await logAudit(
      ctx,
      admin,
      "user.set_roles",
      "profile",
      profileId,
      { roles: before },
      { roles: nextRoles },
    );
    return { ok: true, roles: nextRoles };
  },
});

export const validateTemplate = mutation({
  args: {
    category: v.string(),
    capabilityKey: v.string(),
    validationStatus: v.union(
      v.literal("default_unvalidated"),
      v.literal("validated"),
      v.literal("retired"),
    ),
  },
  handler: async (ctx, { category, capabilityKey, validationStatus }) => {
    const admin = await requireSuperAdmin(ctx);
    const template = await ctx.db
      .query("requirementTemplates")
      .withIndex("by_category_key", (q) =>
        q
          .eq("category", category as Doc<"requirementTemplates">["category"])
          .eq("capabilityKey", capabilityKey),
      )
      .unique();
    if (!template) throw new Error("Requirement template not found");
    const now = Date.now();
    const patch: Partial<Doc<"requirementTemplates">> = {
      validationStatus,
      updatedBy: admin.userId,
      updatedAt: now,
    };
    if (validationStatus === "validated") {
      patch.validatedBy = admin.userId;
      patch.validatedAt = now;
    }
    await ctx.db.patch(template._id, patch);
    await logAudit(
      ctx,
      admin,
      "template.validate",
      "requirement_template",
      `${category}:${capabilityKey}`,
      { validation_status: template.validationStatus },
      { validation_status: validationStatus },
    );
    return { ok: true };
  },
});

const SECRET_KEY_PATTERN = /(secret|password|passwd|token|api[_-]?key|private|credential)/i;

export const updateSetting = mutation({
  args: {
    key: v.string(),
    value: v.any(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, { key, value, description }) => {
    const admin = await requireSuperAdmin(ctx);
    const trimmed = key.trim();
    if (!trimmed) throw new Error("Setting key is required");
    if (SECRET_KEY_PATTERN.test(trimmed)) {
      throw new Error("Secret values cannot be stored in platform settings");
    }
    const existing = await ctx.db
      .query("platformSettings")
      .withIndex("by_key", (q) => q.eq("key", trimmed))
      .unique();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        value,
        description: description ?? existing.description,
        updatedBy: admin.userId,
        updatedAt: now,
      });
      await logAudit(
        ctx,
        admin,
        "setting.update",
        "platform_setting",
        trimmed,
        { value: existing.value },
        { value },
      );
    } else {
      await ctx.db.insert("platformSettings", {
        key: trimmed,
        value,
        description,
        updatedBy: admin.userId,
        updatedAt: now,
      });
      await logAudit(
        ctx,
        admin,
        "setting.update",
        "platform_setting",
        trimmed,
        undefined,
        { value },
      );
    }
    return { ok: true };
  },
});
