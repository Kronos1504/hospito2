import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { currentUser, isDispatch, isStaff } from "./lib/authz";
import { logAudit } from "./lib/audit";

const TERMINAL = ["CLOSED", "CANCELLED", "HANDOFF_COMPLETED"] as const;

const REQUEST_KIND_LABEL: Record<string, string> = {
  traffic_assistance: "Traffic assistance",
  police_escort: "Police escort",
  interfacility_transfer: "Interfacility transfer",
  "108_handoff": "108 handoff",
  information: "Information request",
};

/**
 * Agency coordination overview: partner directory, manual coordination
 * requests and active incidents that can be shared with a partner.
 * External partner systems are not connected; every request is recorded here
 * so staff can act on it by phone/radio and the action is auditable.
 */
export const overview = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user || !isStaff(user)) throw new Error("Not authorized");

    const [agencies, requests, cases, hospitals] = await Promise.all([
      ctx.db.query("partnerAgencies").collect(),
      ctx.db.query("agencyRequests").withIndex("by_created").order("desc").take(80),
      ctx.db.query("emergencyCases").collect(),
      ctx.db.query("hospitals").collect(),
    ]);

    const hospitalName = new Map(hospitals.map((h) => [h._id, h.name]));
    const agencyName = new Map(agencies.map((a) => [a.key, a.name]));
    const caseById = new Map(cases.map((c) => [c._id, c]));

    const activeCases = cases
      .filter((c) => !(TERMINAL as readonly string[]).includes(c.status))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 25)
      .map((c) => ({
        id: c._id,
        caseNumber: c.caseNumber,
        status: c.status,
        category: c.category,
        acuity: c.acuity,
        locationLabel: c.incidentLandmark ?? c.incidentAddress ?? c.locality ?? c.wardCode ?? null,
        lat: c.lat,
        lon: c.lon,
        receivingHospital: c.destinationHospitalId
          ? hospitalName.get(c.destinationHospitalId) ?? null
          : null,
        createdAt: new Date(c.createdAt).toISOString(),
      }));

    return {
      canManage: isDispatch(user),
      agencies: agencies
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((a) => ({
          key: a.key,
          name: a.name,
          kind: a.kind,
          description: a.description,
          integrationStatus: a.integrationStatus,
          notes: a.notes ?? null,
        })),
      requests: requests.map((r) => {
        const c = r.caseId ? caseById.get(r.caseId) : undefined;
        return {
          id: r._id,
          agencyKey: r.agencyKey,
          agencyName: agencyName.get(r.agencyKey) ?? r.agencyKey,
          kind: r.kind,
          kindLabel: REQUEST_KIND_LABEL[r.kind] ?? r.kind,
          status: r.status,
          caseId: r.caseId ?? null,
          caseNumber: c?.caseNumber ?? null,
          caseStatus: c?.status ?? null,
          location: r.location ?? null,
          note: r.note,
          createdByName: r.createdByName ?? null,
          createdAt: new Date(r.createdAt).toISOString(),
          updatedAt: new Date(r.updatedAt).toISOString(),
        };
      }),
      activeCases,
    };
  },
});

export const createRequest = mutation({
  args: {
    agencyKey: v.string(),
    kind: v.union(
      v.literal("traffic_assistance"),
      v.literal("police_escort"),
      v.literal("interfacility_transfer"),
      v.literal("108_handoff"),
      v.literal("information"),
    ),
    caseId: v.optional(v.id("emergencyCases")),
    location: v.optional(v.string()),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    if (!user || !isDispatch(user)) {
      throw new Error("Only dispatch staff can raise an agency request");
    }
    const agency = await ctx.db
      .query("partnerAgencies")
      .withIndex("by_key", (q) => q.eq("key", args.agencyKey))
      .unique();
    if (!agency) throw new Error("Unknown partner agency");
    const note = args.note.trim();
    if (note.length < 4) throw new Error("Add a short note describing the request");
    if (args.caseId) {
      const c = await ctx.db.get(args.caseId);
      if (!c) throw new Error("Case not found");
    }
    const now = Date.now();
    const id = await ctx.db.insert("agencyRequests", {
      agencyKey: args.agencyKey,
      kind: args.kind,
      status: "open",
      caseId: args.caseId,
      location: args.location?.trim() || undefined,
      note,
      createdBy: user.userId,
      createdByName: user.profile?.fullName ?? user.profile?.email ?? undefined,
      createdAt: now,
      updatedAt: now,
    });
    await logAudit(
      ctx,
      user,
      "agency.request.create",
      "agency_request",
      id,
      undefined,
      { agency: agency.name, kind: args.kind },
      args.caseId,
    );
    return { ok: true, id };
  },
});

export const updateRequest = mutation({
  args: {
    requestId: v.id("agencyRequests"),
    status: v.union(v.literal("acknowledged"), v.literal("closed"), v.literal("open")),
  },
  handler: async (ctx, { requestId, status }) => {
    const user = await currentUser(ctx);
    if (!user || !isDispatch(user)) {
      throw new Error("Only dispatch staff can update an agency request");
    }
    const req = await ctx.db.get(requestId);
    if (!req) throw new Error("Request not found");
    await ctx.db.patch(requestId, { status, updatedAt: Date.now() });
    await logAudit(
      ctx,
      user,
      "agency.request.update",
      "agency_request",
      requestId,
      { status: req.status },
      { status },
      req.caseId as Id<"emergencyCases"> | undefined,
    );
    return { ok: true };
  },
});
