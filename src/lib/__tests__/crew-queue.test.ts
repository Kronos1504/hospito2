import { describe, expect, it } from "vitest";
import { nextCrewStatus, parseCrewQueue } from "@/lib/crew-queue";

const at = "2026-01-01T10:00:00Z";
describe("crew status queue", () => {
  it("advances from the last queued update while offline", () => {
    const queue = [{ status: "EN_ROUTE_TO_SCENE" as const, at }];
    expect(nextCrewStatus("AMBULANCE_ASSIGNED", false, queue)).toBe("PATIENT_ONBOARD");
    expect(nextCrewStatus("AMBULANCE_ASSIGNED", false, [...queue, { status: "ARRIVED", at }])).toBeNull();
  });
  it("starts an approved transfer at the destination leg", () => {
    expect(nextCrewStatus("HOSPITAL_SELECTED", true, [])).toBe("EN_ROUTE_TO_HOSPITAL");
    expect(nextCrewStatus("HOSPITAL_SELECTED", true, [{ status: "EN_ROUTE_TO_HOSPITAL", at }])).toBe("ARRIVED");
    expect(nextCrewStatus("HOSPITAL_SELECTED", false, [])).toBeNull();
  });
  it("restores only valid queued updates", () => {
    expect(parseCrewQueue(JSON.stringify([{ status: "ARRIVED", at }, { status: "CLOSED", at }, { status: "ARRIVED", at: "bad" }]))).toEqual([{ status: "ARRIVED", at }]);
    expect(parseCrewQueue("broken")).toEqual([]);
  });
});
