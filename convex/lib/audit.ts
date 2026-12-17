import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { actorLabel, type SessionUser } from "./authz";

export async function logAudit(
  ctx: MutationCtx,
  user: SessionUser | null,
  action: string,
  entityType: string,
  entityId?: string,
  before?: unknown,
  after?: unknown,
  caseId?: Id<"emergencyCases">,
) {
  await ctx.db.insert("auditLogs", {
    actorId: user?.userId,
    actorLabel: await actorLabel(ctx, user),
    action,
    entityType,
    entityId,
    caseId,
    before,
    after,
    createdAt: Date.now(),
  });
}

export async function logHospitalChange(
  ctx: MutationCtx,
  user: SessionUser | null,
  hospitalId: Id<"hospitals">,
  tableName: string,
  itemKey: string,
  oldValue: unknown,
  newValue: unknown,
  provenance?: string,
  verified?: boolean,
  reason?: string,
) {
  await ctx.db.insert("hospitalUpdateLog", {
    hospitalId,
    tableName,
    itemKey,
    oldValue,
    newValue,
    provenance: provenance as never,
    verified,
    changedBy: user?.userId,
    changedByLabel: await actorLabel(ctx, user),
    reason: reason ?? "user_update",
    changedAt: Date.now(),
  });
}
