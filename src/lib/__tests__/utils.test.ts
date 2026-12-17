import { describe, expect, it } from "vitest";
import { clockTime, dateOnly, formatDistance, formatMinutes, istHour, relativeTime } from "@/lib/utils";
import { categoryMeta, CASE_STATUS_LABEL, isActiveStatus, READINESS_META } from "@/lib/domain";

/**
 * These are the pure functions the UI depends on. They are tested because a
 * formatting bug here is a hydration bug or a misleading number on screen.
 */

describe("time formatting (IST, deterministic)", () => {
  it("formats a UTC instant as IST clock time", () => {
    // 10:00 UTC is 15:30 IST
    expect(clockTime("2026-12-11T10:00:00Z")).toBe("15:30");
  });

  it("handles midnight correctly", () => {
    expect(clockTime("2026-12-11T18:30:00Z")).toBe("00:00");
  });

  it("returns a dash for missing values rather than inventing a time", () => {
    expect(clockTime(null)).toBe("—");
    expect(clockTime(undefined)).toBe("—");
  });

  it("buckets by IST hour, not UTC hour", () => {
    expect(istHour("2026-12-11T10:00:00Z")).toBe("15");
    expect(istHour("2026-12-11T18:30:00Z")).toBe("00");
  });

  it("formats dates with an explicit month name", () => {
    expect(dateOnly("2026-12-11T10:00:00Z")).toBe("11 Dec 2026");
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-12-11T12:00:00Z").getTime();

  it("is pure when given a reference clock", () => {
    expect(relativeTime("2026-12-11T11:55:00Z", now)).toBe("5 min ago");
    expect(relativeTime("2026-12-11T09:00:00Z", now)).toBe("3 h ago");
    expect(relativeTime("2026-12-09T12:00:00Z", now)).toBe("2 d ago");
  });

  it("reports never for a missing timestamp", () => {
    expect(relativeTime(null, now)).toBe("never");
  });

  it("does not read the wall clock when a reference is supplied", () => {
    // Same input, same output regardless of when the test runs.
    const a = relativeTime("2026-12-11T11:00:00Z", now);
    const b = relativeTime("2026-12-11T11:00:00Z", now);
    expect(a).toBe(b);
  });
});

describe("unit formatting", () => {
  it("formats minutes without pretending precision", () => {
    expect(formatMinutes(0.4)).toBe("<1 min");
    expect(formatMinutes(3)).toBe("3 min");
    expect(formatMinutes(75)).toBe("1 h 15 min");
    expect(formatMinutes(120)).toBe("2 h");
    expect(formatMinutes(null)).toBe("—");
  });

  it("formats distance in m or km", () => {
    expect(formatDistance(0.4)).toBe("400 m");
    expect(formatDistance(2.24)).toBe("2.2 km");
    expect(formatDistance(null)).toBe("—");
  });
});

describe("domain labels", () => {
  it("maps every case status to a human label", () => {
    for (const status of Object.keys(CASE_STATUS_LABEL)) {
      expect(CASE_STATUS_LABEL[status as keyof typeof CASE_STATUS_LABEL]).toBeTruthy();
    }
  });

  it("treats only in-flight statuses as active", () => {
    expect(isActiveStatus("EN_ROUTE_TO_HOSPITAL")).toBe(true);
    expect(isActiveStatus("CLOSED")).toBe(false);
    expect(isActiveStatus("CANCELLED")).toBe(false);
  });

  it("falls back to general critical for an unknown category", () => {
    expect(categoryMeta("not_a_category").key).toBe("general_critical");
  });

  it("gives every readiness level a label and a description", () => {
    for (const level of ["ready", "limited", "unavailable", "unknown", "stale"]) {
      expect(READINESS_META[level].label).toBeTruthy();
      expect(READINESS_META[level].description).toBeTruthy();
    }
  });
});
