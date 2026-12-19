import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "expire pre-alerts",
  { minutes: 5 },
  internal.scheduled.expirePreAlerts,
  {},
);

crons.interval(
  "capture readiness snapshots",
  { minutes: 30 },
  internal.scheduled.captureReadinessSnapshots,
  {},
);

crons.interval(
  "cleanup expired family tokens",
  { minutes: 60 },
  internal.scheduled.cleanupExpiredFamilyTokens,
  {},
);

crons.interval("check destination readiness", { minutes: 5 }, internal.scheduled.checkDestinationReadiness, {});

export default crons;
