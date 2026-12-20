import { describe, expect, it } from "vitest";
import {
  assessUrgency,
  buildSummary,
  detectCategory,
  detectRedFlags,
  greet,
  parseOnset,
  parseTriState,
  respond,
} from "@/lib/patient/assistant";
import {
  SIM_MINUTE_MS,
  activeStageIndex,
  buildDispatchPlan,
  computeRequestView,
} from "@/lib/patient/simulation";
import type { EmergencyRequestRecord, HospitalCandidate } from "@/lib/patient/types";

describe("patient assistant intake", () => {
  it("classifies emergency categories from natural language", () => {
    expect(detectCategory("My father has severe chest pain")).toBe("cardiac");
    expect(detectCategory("Her face is drooping and speech is slurred")).toBe("stroke");
    expect(detectCategory("He fell from a bike and is bleeding")).toBe("accident_trauma");
    expect(detectCategory("She cannot breathe properly")).toBe("respiratory");
    expect(detectCategory("She is pregnant and having contractions")).toBe("obstetric");
    expect(detectCategory("मेरी माँ को सीने में तेज़ दर्द है")).toBe("cardiac");
  });

  it("detects red-flag symptoms and tri-state answers", () => {
    expect(detectRedFlags("He is unconscious and bleeding heavily")).toEqual(
      expect.arrayContaining(["unconscious", "severe_bleeding"]),
    );
    expect(parseTriState("Yes")).toBe("yes");
    expect(parseTriState("No")).toBe("no");
    expect(parseTriState("Not sure")).toBe("unknown");
    expect(parseTriState("नहीं")).toBe("no");
    expect(parseOnset("10 minutes ago")).toEqual({ label: "10 minutes ago", minutes: 10 });
    expect(parseOnset("just now")).toEqual({ label: "Just now", minutes: 0 });
  });

  it("asks one question at a time and escalates on a red flag", () => {
    let state = greet("en");
    state = respond(state, "My father is having severe chest pain and difficulty breathing");
    expect(state.facts.category).toBe("cardiac");
    // Chest pain and breathing trouble are already known from the message,
    // so the next question is about consciousness.
    expect(state.facts.chestPain).toBe("yes");
    expect(state.facts.breathingDifficulty).toBe("yes");
    expect(state.pending).toBe("conscious");
    // greeting + "that could be serious" + first question (one question at a time)
    expect(state.messages.filter((m) => m.role === "assistant").length).toBe(3);

    state = respond(state, "Yes");
    expect(state.facts.conscious).toBe("yes");
    expect(state.pending).toBe("onset");

    state = respond(state, "He is not responding");
    expect(state.escalation).toBe(true);
    expect(state.facts.conscious).toBe("no");
    expect(state.facts.redFlags).toContain("unconscious");
    // Escalation skips the remaining routine plan and produces the summary.
    expect(state.stage).toBe("summary");
    expect(state.summary).not.toBeNull();
    expect(state.summary?.urgency).toBe("critical");
  });

  it("never diagnoses and reports urgency with reasons", () => {
    let state = respond(greet("en"), "My mother has sudden weakness on one side and slurred speech");
    expect(state.facts.category).toBe("stroke");
    state = respond(state, "Yes"); // weakness on one side
    state = respond(state, "Yes"); // difficulty speaking
    state = respond(state, "No"); // face drooping
    state = respond(state, "10 minutes ago");
    expect(state.summary).not.toBeNull();
    const summary = state.summary ?? buildSummary(state.facts, "en");
    expect(summary.disclaimer.toLowerCase()).toContain("does not diagnose");
    expect(["critical", "high"]).toContain(summary.urgency);
    expect(summary.urgencyBasis.length).toBeGreaterThan(0);
  });

  it("handles unknown answers and incomplete information", () => {
    let state = greet("hi");
    state = respond(state, "सीने में दर्द");
    expect(state.facts.chestPain).toBe("yes");
    state = respond(state, "पता नहीं");
    expect(state.facts.conscious).toBe("unknown");
    expect(state.messages.length).toBeGreaterThanOrEqual(3);
  });

  it("classifies stable reports as moderate or low, not critical", () => {
    const facts = {
      ...greet("en").facts,
      category: "accident_trauma" as const,
      conscious: "yes" as const,
      breathingDifficulty: "no" as const,
      severeBleeding: "no" as const,
      chestPain: "no" as const,
    };
    expect(assessUrgency(facts).urgency).toBe("moderate");
  });
});

function hospital(id: string, lat: number, lon: number, category: string, status = "ready"): HospitalCandidate {
  return {
    id,
    name: `Hospital ${id}`,
    area: "Mumbai",
    category,
    categoryLabel: category,
    status,
    statusLabel: status === "ready" ? "Ready" : "Limited",
    readiness: status,
    lat,
    lon,
  };
}

describe("patient dispatch simulation", () => {
  const patient = { lat: 19.0726, lon: 72.8845 };
  const hospitals = [
    hospital("general", 19.075, 72.886, "general"),
    hospital("cardiac", 19.0751, 72.8863, "specialty"),
  ];
  const ambulances = [
    { id: "a1", code: "MH-12", status: "available", lat: 19.06, lon: 72.87 },
    { id: "a2", code: "MH-13", status: "transporting", lat: 19.07, lon: 72.88 },
  ];

  const record = (createdAt: number): EmergencyRequestRecord => {
    const plan = buildDispatchPlan({
      category: "cardiac",
      location: patient,
      hospitals,
      ambulances,
    });
    return {
      id: "req_test_1",
      emergencyId: "GH-2026-1001",
      createdAt,
      updatedAt: createdAt,
      clientId: "pat_test123",
      isSimulated: true,
      serviceMode: "simulated_dispatch",
      summary: buildSummary(greet("en").facts, "en"),
      location: {
        label: "Kurla, Mumbai",
        lat: patient.lat,
        lon: patient.lon,
        accuracyM: 20,
        locality: "Kurla",
        address: null,
        source: "gps",
        sharedAt: createdAt,
      },
      conversation: { lang: "en", messages: [] },
      dispatch: plan,
    };
  };

  it("assigns the nearest available ambulance and a ready hospital", () => {
    const r = record(1_000);
    expect(r.dispatch.ambulance?.code).toBe("MH-12");
    expect(r.dispatch.initialHospitalId).not.toBeNull();
  });

  it("progresses through the full journey and moves the ambulance", () => {
    const start = 1_500_000;
    const r = record(start);
    const at = (simMinute: number) => computeRequestView(r, start + simMinute * SIM_MINUTE_MS);

    expect(at(0.1).status).toBe("RECEIVED");
    expect(at(0.7).status).toBe("ASSIGNING");
    expect(at(1.2).status).toBe("ASSIGNED");
    const enRoute = at(3);
    expect(enRoute.status).toBe("EN_ROUTE_TO_SCENE");
    expect(enRoute.ambulance?.etaMinutes).toBeGreaterThan(0);
    expect(enRoute.timeline.some((t) => t.key === "assigned")).toBe(true);
    expect(at(6.5).status).toBe("ARRIVING");
    expect(at(8.2).status).toBe("PATIENT_PICKED_UP");
    expect(at(9).status).toBe("EN_ROUTE_TO_HOSPITAL");
    const done = at(21);
    expect(done.status).toBe("HANDED_OVER");
    expect(activeStageIndex(done.activeStage)).toBe(7);

    // Ambulance position changes over time (not a static marker).
    const a = at(2).ambulancePosition;
    const b = at(5).ambulancePosition;
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(Math.hypot((a?.lat ?? 0) - (b?.lat ?? 0), (a?.lon ?? 0) - (b?.lon ?? 0))).toBeGreaterThan(0);
  });

  it("updates the destination to a category-matched hospital when reassessed", () => {
    const start = 2_000_000;
    const r = record(start);
    const at = (simMinute: number) => computeRequestView(r, start + simMinute * SIM_MINUTE_MS);
    const initial = at(1.2).hospital;
    const later = at(6.5);
    // Initial choice is nearest ready (general); reassessment switches to the cardiac-capable hospital.
    expect(initial?.name).toBe("Hospital general");
    expect(later.hospital?.name).toBe("Hospital cardiac");
    expect(later.hospital?.updated).toBe(true);
    const updatedNotice = later.notifications.find((n) => n.id === "destination_updated");
    expect(updatedNotice?.tone).toBe("warning");
    expect(updatedNotice?.body).toContain("Hospital cardiac");
  });

  it("reports an honest unavailable state when no ambulance exists", () => {
    const start = 3_000_000;
    const r = record(start);
    r.dispatch.ambulance = null;
    const view = computeRequestView(r, start + 5_000);
    expect(view.status).toBe("AMBULANCE_UNAVAILABLE");
    expect(view.ambulance).toBeNull();
    expect(view.latestNotification?.tone).toBe("critical");
  });
});
