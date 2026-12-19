/** Suggested prototype review interval, not a clinically validated threshold. */
export const PREALERT_REVIEW_INTERVAL_MS = 5 * 60_000;

export function preAlertReviewDue(createdAt: string | null, updatedAt: string | null, now: number) {
  const last = Date.parse(updatedAt ?? createdAt ?? "");
  return Number.isFinite(last) && now - last >= PREALERT_REVIEW_INTERVAL_MS;
}
