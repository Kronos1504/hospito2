import { describe, expect, it, vi } from "vitest";
const readiness = vi.hoisted(() => ({
  catalogKinds: vi.fn(async () => new Map()),
  hospitalReadiness: vi.fn(),
}));
vi.mock("@convex/lib/readiness", () => readiness);
import { flagHospitalReassessment } from "@convex/lib/reassessment";

function context(cases: Array<Record<string, unknown>>) {
  const patch = vi.fn(async () => {});
  const insert = vi.fn(async () => {});
  const db = {
    query: (table: string) => ({
      withIndex: () => ({
        collect: async () => table === "emergencyCases" ? cases : [
          { capabilityKey: "icu_bed", requirementLevel: "essential", minQuantity: 1 },
        ],
      }),
    }),
    patch, insert,
  };
  return { ctx: { db } as never, patch, insert };
}

describe("destination reassessment", () => {
  it("flags a loss of readiness for human review without changing the destination", async () => {
    readiness.hospitalReadiness.mockResolvedValue({ level: "unavailable", essential_failures: 1, essential_unknown: 0 });
    const { ctx, patch, insert } = context([{ _id: "case", status: "EN_ROUTE_TO_HOSPITAL" }]);
    expect(await flagHospitalReassessment(ctx, "hospital" as never)).toBe(1);
    expect(patch).toHaveBeenCalledWith("case", expect.objectContaining({ reviewReason: expect.stringContaining("unavailable") }));
    expect(insert).toHaveBeenCalledWith("emergencyCaseEvents", expect.objectContaining({ eventType: "destination_reassessment_required" }));
    expect(patch.mock.calls[0]).toHaveLength(2);
  });
  it("does not flag ready or completed cases", async () => {
    readiness.hospitalReadiness.mockResolvedValue({ level: "ready" });
    const { ctx, patch } = context([{ _id: "a", status: "HOSPITAL_SELECTED" }, { _id: "b", status: "CLOSED" }]);
    expect(await flagHospitalReassessment(ctx, "hospital" as never)).toBe(0);
    expect(patch).not.toHaveBeenCalled();
  });
  it("does not duplicate the same review flag", async () => {
    readiness.hospitalReadiness.mockResolvedValue({ level: "stale", essential_failures: 0, essential_unknown: 1 });
    const { ctx, insert } = context([{ _id: "a", status: "HOSPITAL_SELECTED",
      reviewReason: "Destination readiness stale. Re-evaluate alternatives and confirm with the dispatcher." }]);
    expect(await flagHospitalReassessment(ctx, "hospital" as never)).toBe(0);
    expect(insert).not.toHaveBeenCalled();
  });
});
