/** Pure display helpers for the patient portal. */

const IST_TIME = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const IST_DATETIME = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatTimeIST(ms: number): string {
  try {
    return IST_TIME.format(new Date(ms));
  } catch {
    return "--:--";
  }
}

export function formatDateTimeIST(ms: number): string {
  try {
    return `${IST_DATETIME.format(new Date(ms))} IST`;
  } catch {
    return "—";
  }
}

export function formatClockLocal(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function accuracyLabel(accuracyM: number | null): string {
  if (accuracyM === null || !Number.isFinite(accuracyM)) return "Accuracy not reported";
  if (accuracyM < 1) return "Very high accuracy";
  if (accuracyM <= 25) return `Accurate to about ±${Math.round(accuracyM)} m`;
  if (accuracyM <= 250) return `Approximate · ±${Math.round(accuracyM)} m`;
  return `Broad location · ±${Math.round(accuracyM / 1000)} km`;
}

export function relativeFromAge(ms: number, now: number): string {
  const sec = Math.max(0, Math.round((now - ms) / 1000));
  if (sec < 5) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min ago`;
  return `${Math.round(min / 60)} h ago`;
}

export function formatEta(minutes: number | null, status?: string): string {
  if (minutes === null) return "—";
  if (status === "ARRIVING") return "Arriving";
  if (status === "PATIENT_PICKED_UP" || status === "HANDED_OVER") return "—";
  if (minutes <= 0) return "Now";
  return `${minutes} min`;
}

export function clockInStatus(timeline: Array<{ key: string }>, key: string): "normal" | "active" | "pending" {
  const index = timeline.findIndex((t) => t.key === key);
  if (index === -1) return "pending";
  return index === timeline.length - 1 ? "active" : "normal";
}
