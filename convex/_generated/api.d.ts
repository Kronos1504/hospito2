/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as analytics from "../analytics.js";
import type * as auth from "../auth.js";
import type * as cases from "../cases.js";
import type * as config from "../config.js";
import type * as coordination from "../coordination.js";
import type * as crons from "../crons.js";
import type * as dashboard from "../dashboard.js";
import type * as fleet from "../fleet.js";
import type * as hazards from "../hazards.js";
import type * as hospitalOps from "../hospitalOps.js";
import type * as hospitals from "../hospitals.js";
import type * as intake from "../intake.js";
import type * as lib_audit from "../lib/audit.js";
import type * as lib_authz from "../lib/authz.js";
import type * as lib_geo from "../lib/geo.js";
import type * as lib_publicAnalytics from "../lib/publicAnalytics.js";
import type * as lib_readiness from "../lib/readiness.js";
import type * as lib_reassessment from "../lib/reassessment.js";
import type * as lifecycle from "../lifecycle.js";
import type * as matching from "../matching.js";
import type * as scheduled from "../scheduled.js";
import type * as seed from "../seed.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  analytics: typeof analytics;
  auth: typeof auth;
  cases: typeof cases;
  config: typeof config;
  coordination: typeof coordination;
  crons: typeof crons;
  dashboard: typeof dashboard;
  fleet: typeof fleet;
  hazards: typeof hazards;
  hospitalOps: typeof hospitalOps;
  hospitals: typeof hospitals;
  intake: typeof intake;
  "lib/audit": typeof lib_audit;
  "lib/authz": typeof lib_authz;
  "lib/geo": typeof lib_geo;
  "lib/publicAnalytics": typeof lib_publicAnalytics;
  "lib/readiness": typeof lib_readiness;
  "lib/reassessment": typeof lib_reassessment;
  lifecycle: typeof lifecycle;
  matching: typeof matching;
  scheduled: typeof scheduled;
  seed: typeof seed;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
};
