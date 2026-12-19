import { describe, expect, it } from "vitest";
import { PREALERT_REVIEW_INTERVAL_MS, preAlertReviewDue } from "@/lib/prealert-review";

describe("pre-alert review reminder", () => {
  const created = "2026-01-01T10:00:00Z";
  const start = Date.parse(created);
  it("becomes due after the prototype interval", () => {
    expect(preAlertReviewDue(created, null, start + PREALERT_REVIEW_INTERVAL_MS - 1)).toBe(false);
    expect(preAlertReviewDue(created, null, start + PREALERT_REVIEW_INTERVAL_MS)).toBe(true);
  });
  it("uses the latest ETA update and handles missing timestamps", () => {
    expect(preAlertReviewDue(created, "2026-01-01T10:04:00Z", start + PREALERT_REVIEW_INTERVAL_MS)).toBe(false);
    expect(preAlertReviewDue(null, null, start)).toBe(false);
  });
});
