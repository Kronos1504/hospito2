import type { CaseStatus } from "@/lib/domain";

export type QueuedCrewUpdate = { status: CaseStatus; at: string };
const FLOW: CaseStatus[] = ["EN_ROUTE_TO_SCENE", "PATIENT_ONBOARD", "EN_ROUTE_TO_HOSPITAL", "ARRIVED"];

export function nextCrewStatus(status: string, transferPending: boolean, queue: QueuedCrewUpdate[]): CaseStatus | null {
  const effective = queue.at(-1)?.status ?? status;
  if (effective === "HOSPITAL_SELECTED" && transferPending) return "EN_ROUTE_TO_HOSPITAL";
  const index = FLOW.indexOf(effective as CaseStatus);
  if (index >= 0) return FLOW[index + 1] ?? null;
  if (effective === "AMBULANCE_ASSIGNED") return FLOW[0];
  return null;
}

export function parseCrewQueue(value: string | null): QueuedCrewUpdate[] {
  try {
    const parsed: unknown = JSON.parse(value ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is QueuedCrewUpdate =>
      item && typeof item === "object" && FLOW.includes(item.status) &&
      typeof item.at === "string" && Number.isFinite(Date.parse(item.at))
    );
  } catch { return []; }
}
