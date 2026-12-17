import "server-only";
import { api } from "@convex/_generated/api";
import { serverQuery } from "@/lib/convex/server";

export type CityConfig = {
  name: string;
  centerLat: number;
  centerLon: number;
  bboxWest: number;
  bboxSouth: number;
  bboxEast: number;
  bboxNorth: number;
};

export type PlatformConfig = {
  city: CityConfig;
  monsoonMode: boolean;
};

export const DEFAULT_CITY: CityConfig = {
  name: "Mumbai",
  centerLat: 19.076,
  centerLon: 72.8777,
  bboxWest: 72.75,
  bboxSouth: 18.85,
  bboxEast: 73.05,
  bboxNorth: 19.32,
};

const DEFAULT_CONFIG: PlatformConfig = { city: DEFAULT_CITY, monsoonMode: false };

/** City profile and non-secret platform settings. Falls back to Mumbai. */
export async function getPublicConfig(): Promise<PlatformConfig> {
  try {
    const cfg = (await serverQuery(api.config.publicConfig, {})) as PlatformConfig;
    return {
      city: { ...DEFAULT_CITY, ...(cfg?.city ?? {}) },
      monsoonMode: Boolean(cfg?.monsoonMode),
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}
