import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "@convex/_generated/api";
import { publicQuery } from "@/lib/convex/server";
import { buildPublicDashboard, type DashboardSnapshot } from "@/lib/public-dashboard";
import { route } from "@/lib/routing";
import { buildDispatchPlan } from "@/lib/patient/simulation";
import { createRequestRecord, listRequestRecords } from "@/lib/patient/store";
import { computeRequestView } from "@/lib/patient/simulation";
import type {
  AmbulanceCandidate,
  ConversationLanguage,
  EmergencyRequestRecord,
  HospitalCandidate,
  PatientRequestListItem,
} from "@/lib/patient/types";

const tri = z.enum(["yes", "no", "unknown"]).nullable();

const requestSchema = z.object({
  clientId: z.string().min(6).max(80),
  summary: z.object({
    category: z.enum(["cardiac", "stroke", "accident_trauma", "respiratory", "obstetric", "general"]),
    urgentHelp: z.boolean(),
    urgency: z.enum(["critical", "high", "moderate", "low"]),
    urgencyBasis: z.array(z.string()),
    description: z.string().max(800),
    symptoms: z.array(z.string().max(80)).max(12),
    conscious: tri,
    breathingDifficulty: tri,
    severeBleeding: tri,
    onsetLabel: z.string().max(80).nullable(),
    redFlags: z.array(z.string()).max(12),
    disclaimer: z.string().max(600),
    generatedAt: z.number(),
  }),
  location: z.object({
    label: z.string().min(1).max(160),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    accuracyM: z.number().nonnegative().max(100000).nullable(),
    locality: z.string().max(120).nullable(),
    address: z.string().max(240).nullable(),
    source: z.enum(["gps", "landmark"]),
    sharedAt: z.number(),
  }),
  conversation: z.object({
    lang: z.enum(["en", "hi", "mr"]),
    messages: z
      .array(
        z.object({
          id: z.string().max(80),
          role: z.enum(["assistant", "patient"]),
          text: z.string().max(2000),
          at: z.number(),
          kind: z.enum(["text", "summary", "location"]).optional(),
        }),
      )
      .max(120),
  }),
});

export async function GET(request: Request) {
  const clientId = new URL(request.url).searchParams.get("clientId") ?? "";
  if (!clientId) return NextResponse.json({ requests: [] });
  const records = await listRequestRecords(clientId);
  const now = Date.now();
  const requests: PatientRequestListItem[] = records.map((r) => {
    const view = computeRequestView(r, now);
    return {
      id: r.id,
      emergencyId: r.emergencyId,
      createdAt: r.createdAt,
      status: view.status,
      statusLabel: view.statusLabel,
      urgency: view.urgency,
      category: r.summary.category,
      locationLabel: r.location.label,
    };
  });
  return NextResponse.json(
    { requests },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid emergency request", issues: parsed.error.issues.slice(0, 4) }, { status: 400 });
  }
  const input = parsed.data;

  // Read the same network snapshot the public dashboard uses to pick a
  // simulated ambulance and a suitable receiving hospital.
  let hospitals: HospitalCandidate[] = [];
  let ambulances: AmbulanceCandidate[] = [];
  try {
    const snapshot = (await publicQuery(api.hospitals.publicNetwork, {})) as unknown as DashboardSnapshot;
    const data = buildPublicDashboard(snapshot);
    hospitals = data.hospitals.map((h) => ({
      id: h.id,
      name: h.displayName,
      area: h.area,
      category: h.category,
      categoryLabel: h.categoryLabel,
      status: h.status,
      statusLabel: h.statusLabel,
      readiness: h.readiness,
      lat: h.lat,
      lon: h.lon,
    }));
    ambulances = data.ambulances.map((a) => ({
      id: a.id,
      code: a.code,
      status: a.status,
      lat: a.lat,
      lon: a.lon,
    }));
  } catch {
    // Snapshot unavailable: the request still records and reports the honest
    // "ambulance unavailable" state instead of claiming a dispatch.
  }

  const patient = { lat: input.location.lat, lon: input.location.lon };
  // Best-effort road geometry from the existing routing abstraction.
  let routes: { toScene: [number, number][]; toHospital: [number, number][]; provider: string } | undefined;
  try {
    const amb = ambulances
      .filter((a) => a.status === "available")
      .sort((a, b) => Math.hypot(a.lat - patient.lat, a.lon - patient.lon) - Math.hypot(b.lat - patient.lat, b.lon - patient.lon))[0];
    const initial = hospitals
      .filter((h) => h.status === "ready")
      .sort((a, b) => Math.hypot(a.lat - patient.lat, a.lon - patient.lon) - Math.hypot(b.lat - patient.lat, b.lon - patient.lon))[0];
    if (amb && initial) {
      const [toScene, toHospital] = await Promise.all([
        route({ lat: amb.lat, lon: amb.lon }, patient, { alternatives: 1, timeoutMs: 3500 }),
        route(patient, { lat: initial.lat, lon: initial.lon }, { alternatives: 1, timeoutMs: 3500 }),
      ]);
      const a = toScene.alternatives[0];
      const b = toHospital.alternatives[0];
      if (a && b) {
        routes = { toScene: a.geometry, toHospital: b.geometry, provider: toScene.provider };
      }
    }
  } catch {
    routes = undefined;
  }

  const dispatch = buildDispatchPlan({
    category: input.summary.category,
    location: patient,
    hospitals,
    ambulances,
    routes,
  });

  const createdAt = Date.now();
  const record = await createRequestRecord({
    clientId: input.clientId,
    createdAt,
    summary: { ...input.summary, generatedAt: createdAt } as EmergencyRequestRecord["summary"],
    location: input.location as EmergencyRequestRecord["location"],
    conversation: {
      lang: input.conversation.lang as ConversationLanguage,
      messages: input.conversation.messages,
    },
    dispatch,
  });

  const view = computeRequestView(record, createdAt);
  return NextResponse.json({ request: view }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
