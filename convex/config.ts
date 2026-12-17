import { query } from "./_generated/server";

/**
 * Public platform configuration (non-secret). The admin screen edits these
 * values in platformSettings. Defaults are Mumbai so a fresh deployment works
 * before any admin change.
 */
export const CITY_DEFAULTS = {
  name: "Mumbai",
  centerLat: 19.076,
  centerLon: 72.8777,
  bboxWest: 72.75,
  bboxSouth: 18.85,
  bboxEast: 73.05,
  bboxNorth: 19.32,
};

function num(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export const publicConfig = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("platformSettings").collect();
    const map = new Map<string, unknown>(rows.map((r) => [r.key, r.value]));
    const name =
      typeof map.get("city_name") === "string" && String(map.get("city_name")).trim()
        ? String(map.get("city_name")).trim()
        : CITY_DEFAULTS.name;
    return {
      city: {
        name,
        centerLat: num(map.get("city_center_lat"), CITY_DEFAULTS.centerLat),
        centerLon: num(map.get("city_center_lon"), CITY_DEFAULTS.centerLon),
        bboxWest: num(map.get("city_bbox_west"), CITY_DEFAULTS.bboxWest),
        bboxSouth: num(map.get("city_bbox_south"), CITY_DEFAULTS.bboxSouth),
        bboxEast: num(map.get("city_bbox_east"), CITY_DEFAULTS.bboxEast),
        bboxNorth: num(map.get("city_bbox_north"), CITY_DEFAULTS.bboxNorth),
      },
      monsoonMode: map.get("monsoon_mode") === true,
    };
  },
});
