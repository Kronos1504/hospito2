import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireStaff } from "./lib/authz";
import { haversineM, pointInMultiPolygon } from "./lib/geo";

export const requirementTemplate = query({
  args: { category: v.string() },
  handler: async (ctx, { category }) => {
    await requireStaff(ctx);
    const [templates, catalog] = await Promise.all([
      ctx.db.query("requirementTemplates").collect(),
      ctx.db.query("capabilityCatalog").collect(),
    ]);
    const meta = new Map(catalog.map((c) => [c.key, c]));
    return templates
      .filter((t) => t.category === category)
      .sort((a, b) => a.capabilityKey.localeCompare(b.capabilityKey))
      .map((t) => {
        const cat = meta.get(t.capabilityKey);
        return {
          key: t.capabilityKey,
          label: cat?.label ?? t.capabilityKey,
          kind: cat?.kind ?? "facility",
          level: t.requirementLevel,
          min: t.minQuantity,
          rationale: t.rationale ?? null,
          validationStatus: t.validationStatus,
        };
      });
  },
});

export const capabilityCatalog = query({
  args: {},
  handler: async (ctx) => {
    await requireStaff(ctx);
    const rows = await ctx.db
      .query("capabilityCatalog")
      .withIndex("by_key")
      .order("asc")
      .collect();
    return rows.map((r) => ({
      key: r.key,
      label: r.label,
      kind: r.kind,
      sort_order: r.sortOrder,
    }));
  },
});

export const wardAtPoint = query({
  args: { lat: v.number(), lon: v.number() },
  handler: async (ctx, { lat, lon }) => {
    const wards = await ctx.db.query("wards").collect();
    const hit = wards.find(
      (w) => w.boundary && pointInMultiPolygon(lon, lat, w.boundary),
    );
    if (hit) return { code: hit.code, name: hit.name };
    // Fall back to the nearest ward centroid.
    let best: { code: string; name: string; dist: number } | null = null;
    for (const w of wards) {
      if (w.centroidLat === undefined || w.centroidLon === undefined) continue;
      const dist = haversineM(
        { lat, lon },
        { lat: w.centroidLat, lon: w.centroidLon },
      );
      if (!best || dist < best.dist) {
        best = { code: w.code, name: w.name, dist };
      }
    }
    return best ? { code: best.code, name: best.name } : null;
  },
});

export const localityAtPoint = query({
  args: { lat: v.number(), lon: v.number() },
  handler: async (ctx, { lat, lon }) => {
    const rows = await ctx.db.query("localities").collect();
    let best: { name: string; dist: number } | null = null;
    for (const l of rows) {
      const dist = haversineM({ lat, lon }, l);
      if (!best || dist < best.dist) best = { name: l.name, dist };
    }
    return best ? { name: best.name } : null;
  },
});
