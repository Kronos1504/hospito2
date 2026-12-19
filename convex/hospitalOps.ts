import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { isHospitalUserOf, requireStaff, type SessionUser } from "./lib/authz";
import { logHospitalChange } from "./lib/audit";
import { flagHospitalReassessment } from "./lib/reassessment";

async function assertHospitalEditor(
  ctx: Parameters<typeof logHospitalChange>[0],
  user: SessionUser,
  hospitalId: Id<"hospitals">,
) {
  if (user.roles.includes("super_admin")) return;
  if (!isHospitalUserOf(user, hospitalId)) {
    throw new ConvexError("Not authorized for this hospital");
  }
}

export const updateResource = mutation({
  args: {
    hospitalId: v.id("hospitals"),
    resourceKey: v.string(),
    availableCount: v.union(v.number(), v.null()),
    totalCount: v.union(v.number(), v.null()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireStaff(ctx);
    await assertHospitalEditor(ctx, user, args.hospitalId);
    const row = await ctx.db
      .query("hospitalResources")
      .withIndex("by_hospital_key", (q) =>
        q.eq("hospitalId", args.hospitalId).eq("resourceKey", args.resourceKey),
      )
      .unique();
    if (!row) throw new ConvexError("Resource row not found");
    if (
      args.availableCount !== null &&
      args.totalCount !== null &&
      args.availableCount > args.totalCount
    ) {
      throw new ConvexError("Available cannot exceed total");
    }
    const now = Date.now();
    await ctx.db.patch(row._id, {
      availableCount: args.availableCount ?? undefined,
      totalCount: args.totalCount ?? undefined,
      provenance: "manual",
      verified: true,
      reportedBy: user.userId,
      reportedAt: now,
      updatedAt: now,
    });
    await logHospitalChange(
      ctx,
      user,
      args.hospitalId,
      "hospital_resources",
      args.resourceKey,
      { available: row.availableCount ?? null, total: row.totalCount ?? null },
      { available: args.availableCount, total: args.totalCount },
      "manual",
      true,
      args.note,
    );
    await flagHospitalReassessment(ctx, args.hospitalId);
    return { ok: true };
  },
});

export const updateStatus = mutation({
  args: {
    hospitalId: v.id("hospitals"),
    kind: v.union(
      v.literal("capability"),
      v.literal("specialist"),
      v.literal("equipment"),
    ),
    key: v.string(),
    status: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireStaff(ctx);
    await assertHospitalEditor(ctx, user, args.hospitalId);
    const now = Date.now();

    if (args.kind === "specialist") {
      const row = await ctx.db
        .query("hospitalSpecialists")
        .withIndex("by_hospital_key", (q) =>
          q.eq("hospitalId", args.hospitalId).eq("specialtyKey", args.key),
        )
        .unique();
      if (!row) throw new ConvexError("Specialist row not found");
      await ctx.db.patch(row._id, {
        status: args.status as Doc<"hospitalSpecialists">["status"],
        provenance: "manual",
        verified: true,
        reportedBy: user.userId,
        reportedAt: now,
        note: args.note,
        updatedAt: now,
      });
      await logHospitalChange(
        ctx, user, args.hospitalId, "hospital_specialists", args.key,
        { status: row.status }, { status: args.status }, "manual", true, args.note,
      );
    } else if (args.kind === "equipment") {
      const row = await ctx.db
        .query("hospitalEquipment")
        .withIndex("by_hospital_key", (q) =>
          q.eq("hospitalId", args.hospitalId).eq("equipmentKey", args.key),
        )
        .unique();
      if (!row) throw new ConvexError("Equipment row not found");
      await ctx.db.patch(row._id, {
        status: args.status as Doc<"hospitalEquipment">["status"],
        provenance: "manual",
        verified: true,
        reportedBy: user.userId,
        reportedAt: now,
        note: args.note,
        updatedAt: now,
      });
      await logHospitalChange(
        ctx, user, args.hospitalId, "hospital_equipment", args.key,
        { status: row.status }, { status: args.status }, "manual", true, args.note,
      );
    } else {
      const row = await ctx.db
        .query("hospitalCapabilities")
        .withIndex("by_hospital_key", (q) =>
          q.eq("hospitalId", args.hospitalId).eq("capabilityKey", args.key),
        )
        .unique();
      if (!row) throw new ConvexError("Capability row not found");
      await ctx.db.patch(row._id, {
        status: args.status as Doc<"hospitalCapabilities">["status"],
        provenance: "manual",
        verified: true,
        reportedBy: user.userId,
        reportedAt: now,
        note: args.note,
        updatedAt: now,
      });
      await logHospitalChange(
        ctx, user, args.hospitalId, "hospital_capabilities", args.key,
        { status: row.status }, { status: args.status }, "manual", true, args.note,
      );
    }
    await flagHospitalReassessment(ctx, args.hospitalId);
    return { ok: true };
  },
});

export const updateReceivingStatus = mutation({
  args: {
    hospitalId: v.id("hospitals"),
    status: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireStaff(ctx);
    await assertHospitalEditor(ctx, user, args.hospitalId);
    const hospital = await ctx.db.get(args.hospitalId);
    if (!hospital) throw new ConvexError("Hospital not found");
    const now = Date.now();
    await ctx.db.patch(args.hospitalId, {
      receivingStatus: args.status as Doc<"hospitals">["receivingStatus"],
      receivingStatusProvenance: "manual",
      receivingStatusUpdatedAt: now,
      receivingStatusNote: args.note,
      updatedAt: now,
    });
    await logHospitalChange(
      ctx, user, args.hospitalId, "hospitals", "receiving_status",
      { status: hospital.receivingStatus }, { status: args.status }, "manual", true, args.note,
    );
    await flagHospitalReassessment(ctx, args.hospitalId);
    return { ok: true };
  },
});
