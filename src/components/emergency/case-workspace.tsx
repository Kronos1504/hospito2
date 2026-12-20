"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity, AlertTriangle, Ambulance, Bell, Building2, Check, CheckCircle2, Clock,
  MapPin, ShieldAlert, X, XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Label, StatusPill, Textarea } from "@/components/ui";
import { EmergencyMap, type MapMarker, type MapPolygon, type MapRoute } from "@/components/maps/emergency-map";
import {
  CASE_STATUS_LABEL, PRE_ALERT_STATUS_META, READINESS_META,
  VEHICLE_CATEGORY_LABEL, categoryMeta, type CaseStatus,
} from "@/lib/domain";
import { clockTime, cn, formatDistance, formatMinutes, fullDateTime, relativeTime } from "@/lib/utils";
import type { Candidate, MatchResult } from "@/lib/matching";
import type { AmbulanceSceneEtas } from "@/lib/ambulance-eta";
import { PreAlertReviewNotice } from "@/components/prealerts/prealert-review-notice";
import type {
  CaseDetail, CaseRequirement, CaseVitalsRow, CaseFamilyLink, CaseMatchingRun,
} from "@/lib/data/case";
import { useConvex } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

type AmbulanceRow = {
  id: string;
  call_sign: string;
  vehicle_category: string;
  status: string;
  base_name: string | null;
  gps_status: string;
  last_location_at: string | null;
  lat: number | null;
  lon: number | null;
  equipment: string[];
};

type PreAlertRow = {
  id: string;
  status: string;
  eta_at: string | null;
  previous_eta_at: string | null;
  eta_updated_at: string | null;
  created_at: string;
  sent_at: string | null;
  acknowledged_at: string | null;
  accepted_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  required_facilities: string[];
  required_specialists: string[];
  ambulance_call_sign: string | null;
  hospitals: { name: string } | null;
};

type TimelineRow = {
  id: number;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  actor_label: string | null;
  payload: Record<string, unknown>;
  created_at: string;
};

export function CaseWorkspace({
  detail,
  requirements,
  timeline,
  routes,
  vitals,
  familyLinks,
  matchingRuns,
  preAlerts,
  hospitalAssignments,
  ambulanceAssignments,
  handoff,
  ambulances,
  ambulanceEtas,
  canDispatch,
  canHospital,
  hospitalName,
  match,
  nowIso,
}: {
  detail: CaseDetail;
  requirements: CaseRequirement[];
  timeline: TimelineRow[];
  routes: Array<{
    id: string; leg: string; provider: string; distance_m: number | null; duration_s: number | null;
    eta_at: string | null; traffic_aware: boolean; confidence: string; source: string; computed_at: string; is_current: boolean;
    hazards_considered?: Array<{ id?: string; title?: string; severity?: string; delay_minutes?: number }>;
    note: string | null;
  }>;
  vitals: CaseVitalsRow[];
  familyLinks: CaseFamilyLink[];
  matchingRuns: CaseMatchingRun[];
  preAlerts: PreAlertRow[];
  hospitalAssignments: Array<{
    id: string; hospital_id: string; status: string; rank: number | null; eligibility: string | null;
    eta_minutes: number | null; approved_at: string; confirmed_at: string | null; rejected_at: string | null;
    rejection_reason: string | null; hospitals: { name: string; short_name: string | null } | null;
  }>;
  ambulanceAssignments: Array<{
    id: string; ambulance_id: string; status: string; eta_to_scene_minutes: number | null;
    created_at: string; accepted_at: string | null; declined_at: string | null; decline_reason: string | null;
    ambulances: { call_sign: string; vehicle_category: string } | null;
  }>;
  handoff: Record<string, unknown> | null;
  ambulances: AmbulanceRow[];
  ambulanceEtas: AmbulanceSceneEtas | null;
  canDispatch: boolean;
  canHospital: boolean;
  hospitalName: string | null;
  match: MatchResult | null;
  nowIso: string;
}) {
  const router = useRouter();
  const convex = useConvex();
  const nowMs = new Date(nowIso).getTime();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<"matching" | "dispatch" | "prealert" | "patient" | "timeline">("matching");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [overrideTarget, setOverrideTarget] = useState<Candidate | null>(null);
  const [overrideReason, setOverrideReason] = useState("");
  const [etaValue, setEtaValue] = useState("");
  const [handoffClinician, setHandoffClinician] = useState("");
  const [handoffNotes, setHandoffNotes] = useState("");
  const [reachArea, setReachArea] = useState<[number, number][] | null>(null);
  const [reachSource, setReachSource] = useState<string | null>(null);
  const [identity, setIdentity] = useState<{
    patient_name: string | null; caller_name: string | null; caller_phone: string | null;
    relation_to_patient: string | null; notes: string | null; updated_at: string | null;
  } | null>(null);
  const [identityLoaded, setIdentityLoaded] = useState(false);
  const [identityBusy, setIdentityBusy] = useState(false);
  const [vitalsForm, setVitalsForm] = useState({
    heartRate: "", systolicBp: "", diastolicBp: "", spo2: "",
    respiratoryRate: "", temperatureC: "", gcs: "", bloodGlucoseMgdl: "", notes: "",
  });
  const [qualified, setQualified] = useState(false);
  const [vitalsBusy, setVitalsBusy] = useState(false);

  const cat = categoryMeta(detail.category);
  const activePreAlert = preAlerts.find((p) => !["REJECTED", "EXPIRED", "CANCELLED"].includes(p.status)) ?? null;
  const preStatus = activePreAlert?.status ?? "";
  const canAcceptPre = ["SENT", "DELIVERED", "ACKNOWLEDGED"].includes(preStatus);
  const canPreparePre = ["SENT", "DELIVERED", "ACKNOWLEDGED", "ACCEPTED"].includes(preStatus);
  const canReadyPre = ["SENT", "DELIVERED", "ACKNOWLEDGED", "ACCEPTED", "PREPARING"].includes(preStatus);
  const activeHospitalAssignment = hospitalAssignments.find((h) => ["approved", "confirmed"].includes(h.status)) ?? null;
  const activeAmbulanceAssignment = ambulanceAssignments.find((a) => ["pending_acceptance", "accepted"].includes(a.status)) ?? null;
  const availableAmbulances = useMemo(
    () =>
      ambulances
        .filter((a) => a.status === "available")
        .map((a) => ({ ambulance: a, eta: ambulanceEtas?.byId[a.id] ?? null }))
        .sort(
          (x, y) =>
            (x.eta?.etaMinutes ?? Infinity) - (y.eta?.etaMinutes ?? Infinity) ||
            x.ambulance.call_sign.localeCompare(y.ambulance.call_sign),
        ),
    [ambulances, ambulanceEtas],
  );
  const ambulanceEtaNote = ambulanceEtas?.trafficAware
    ? "live traffic-aware ETA"
    : ambulanceEtas?.conditionsApplied.length
      ? `road ETA + ${ambulanceEtas.conditionsApplied.join(", ")} allowance`
      : "road-network ETA, not traffic-aware";

  useEffect(() => {
    if (detail.lat === null || detail.lon === null) return;
    const controller = new AbortController();
    fetch(`/api/reachable?lat=${detail.lat}&lon=${detail.lon}&minutes=15`, {
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((json: { boundary?: [number, number][] | null; source?: string | null }) => {
        setReachArea(json.boundary ?? null);
        setReachSource(json.source ?? null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [detail.lat, detail.lon]);

  const markers: MapMarker[] = useMemo(() => {
    const out: MapMarker[] = [];
    if (detail.lat !== null && detail.lon !== null) {
      out.push({
        id: "incident",
        lat: detail.lat,
        lon: detail.lon,
        kind: "incident",
        label: detail.caseNumber,
        color: cat.color,
      });
    }
    for (const c of match?.candidates ?? []) {
      out.push({
        id: `h-${c.hospital_id}`,
        lat: c.lat,
        lon: c.lon,
        kind: "hospital",
        label: c.short_name ?? c.name,
        color: (READINESS_META[c.readiness.level] ?? READINESS_META.unknown).fg,
        selected: c.hospital_id === detail.destinationHospitalId,
        dimmed: !c.eligible,
      });
    }
    const amb = ambulances.find((a) => a.id === detail.currentAmbulanceId);
    if (amb) {
      // Ambulance position is fetched separately; show it only when we have coordinates.
    }
    return out;
  }, [detail, match, ambulances, cat.color]);

  const routesForMap: MapRoute[] = useMemo(() => {
    const out: MapRoute[] = [];
    const recommended = match?.recommended;
    if (recommended?.route_geometry && recommended.route_geometry.length > 1) {
      out.push({ id: "rec", coordinates: recommended.route_geometry, color: "#252B35", width: 4 });
    }
    return out;
  }, [match]);

  const areas = useMemo<MapPolygon[]>(
    () => (reachArea ? [{ id: "reach-15", coordinates: reachArea, color: "#C65B5B", fillOpacity: 0.1 }] : []),
    [reachArea],
  );

  const fitTo = useMemo(() => {
    const pts: [number, number][] = [];
    if (detail.lon !== null && detail.lat !== null) pts.push([detail.lon, detail.lat]);
    const dest = match?.candidates.find((c) => c.hospital_id === detail.destinationHospitalId);
    if (dest) pts.push([dest.lon, dest.lat]);
    return pts.length ? pts : undefined;
  }, [detail, match]);

  async function callRpc(name: string, args: Record<string, unknown>, successMessage: string) {
    setBusy(name);
    const caseId = args.p_case as Id<"emergencyCases">;
    try {
      switch (name) {
        case "approve_destination":
          await convex.mutation(api.lifecycle.approveDestination, {
            caseId,
            hospitalId: args.p_hospital as Id<"hospitals">,
            snapshot: args.p_snapshot,
            overrideReason: (args.p_override_reason as string | null) ?? undefined,
          });
          break;
        case "assign_ambulance":
          await convex.mutation(api.lifecycle.assignAmbulance, {
            caseId,
            ambulanceId: args.p_ambulance as Id<"ambulances">,
            recommendation: args.p_recommendation,
          });
          break;
        case "transition_case":
          await convex.mutation(api.lifecycle.transitionCase, {
            caseId,
            to: args.p_to as string,
            note: (args.p_note as string | null) ?? undefined,
            payload: args.p_payload,
          });
          break;
        case "create_pre_alert":
          await convex.mutation(api.lifecycle.createPreAlert, {
            caseId,
            summary: (args.p_summary as string | null) ?? undefined,
          });
          break;
        case "ack_pre_alert":
          await convex.mutation(api.lifecycle.ackPreAlert, {
            preAlertId: args.p_pre_alert as Id<"preAlerts">,
            response: args.p_response as string,
            note: (args.p_note as string | null) ?? undefined,
            missing: (args.p_missing as string[]) ?? [],
          });
          break;
        case "reject_hospital":
          await convex.mutation(api.lifecycle.rejectHospital, {
            caseId,
            reason: args.p_reason as string,
            missing: (args.p_missing as string[]) ?? [],
          });
          break;
        case "update_case_eta":
          await convex.mutation(api.lifecycle.updateCaseEta, {
            caseId,
            etaAt: args.p_eta_at as string,
            reason: (args.p_reason as string | null) ?? undefined,
          });
          break;
        case "record_handoff":
          await convex.mutation(api.lifecycle.recordHandoff, {
            caseId,
            clinician: (args.p_receiving_clinician as string | null) ?? undefined,
            notes: (args.p_notes as string | null) ?? undefined,
            complete: Boolean(args.p_complete),
          });
          break;
        default:
          throw new Error(`Unknown action ${name}`);
      }
      toast.success(successMessage);
      startTransition(() => router.refresh());
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The action failed.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function approve(hospitalId: string, candidate: Candidate, overrideReason?: string) {
    return await callRpc(
      "approve_destination",
      {
        p_case: detail.id,
        p_hospital: hospitalId,
        p_snapshot: {
          rank: candidate.rank,
          eligibility: candidate.eligibility,
          eta_minutes: candidate.eta_minutes,
          readiness: candidate.readiness,
          distance_km: candidate.distance_km,
          route_available: candidate.route_available,
          rank_reason: candidate.rank_reason,
          hazards_considered: candidate.hazards_considered,
          hazard_delay_minutes: candidate.hazard_delay_minutes,
          condition_delay_minutes: candidate.condition_delay_minutes,
          conditions_applied: candidate.conditions_applied,
          matching_run_id: match?.matchingRunId ?? null,
        },
        p_override_reason: overrideReason ?? null,
      },
      "Destination approved",
    );
  }

  async function confirmOverride() {
    if (!overrideTarget) return;
    if (overrideReason.trim().length < 4) {
      toast.error("Give a short written reason for the override.");
      return;
    }
    const ok = await approve(overrideTarget.hospital_id, overrideTarget, overrideReason.trim());
    if (ok) {
      setOverrideTarget(null);
      setOverrideReason("");
    }
  }

  async function assign(ambulanceId: string, eta: number | null) {
    await callRpc(
      "assign_ambulance",
      {
        p_case: detail.id,
        p_ambulance: ambulanceId,
        p_recommendation: { eta_to_scene_minutes: eta, recommended: true },
      },
      "Ambulance assigned",
    );
  }

  async function transition(to: CaseStatus) {
    await callRpc("transition_case", { p_case: detail.id, p_to: to, p_note: null, p_payload: {} }, `Case moved to ${CASE_STATUS_LABEL[to]}`);
  }

  async function sendPreAlert() {
    await callRpc("create_pre_alert", { p_case: detail.id, p_summary: detail.description }, "Pre-alert record created");
  }

  async function respondPreAlert(response: string, note?: string) {
    if (!activePreAlert) return;
    await callRpc(
      "ack_pre_alert",
      { p_pre_alert: activePreAlert.id, p_response: response, p_note: note ?? null, p_missing: [] },
      `Pre-alert ${response.replace("_", " ")}`,
    );
  }

  async function rejectHospital() {
    if (rejectReason.trim().length < 4) {
      toast.error("Give a reason for declining — it is recorded and shown to dispatch.");
      return;
    }
    const ok = await callRpc(
      "reject_hospital",
      { p_case: detail.id, p_reason: rejectReason, p_missing: [] },
      "Hospital decline recorded for dispatcher review",
    );
    if (ok) {
      setRejectOpen(false);
      setRejectReason("");
    }
  }

  async function updateEta() {
    if (!etaValue) return;
    const date = new Date(`${etaValue}+05:30`);
    if (!Number.isFinite(date.getTime())) { toast.error("Enter a valid arrival date and time."); return; }
    const iso = date.toISOString();
    await callRpc("update_case_eta", { p_case: detail.id, p_eta_at: iso, p_reason: "Crew reported delay" }, "ETA updated in the hospital pre-alert record");
  }

  async function recordHandoff(complete: boolean) {
    await callRpc(
      "record_handoff",
      { p_case: detail.id, p_receiving_clinician: handoffClinician || null, p_notes: handoffNotes || null, p_complete: complete },
      complete ? "Handoff recorded" : "Handoff started",
    );
  }

  async function viewIdentity() {
    setIdentityBusy(true);
    try {
      const data = await convex.mutation(api.lifecycle.readPatientIdentity, {
        caseId: detail.id as Id<"emergencyCases">,
      });
      setIdentity(data ?? null);
      setIdentityLoaded(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load patient identity.");
    } finally {
      setIdentityBusy(false);
    }
  }

  async function submitVitals() {
    const num = (v: string) => (v.trim() === "" ? undefined : Number(v));
    const payload = {
      caseId: detail.id as Id<"emergencyCases">,
      heartRate: num(vitalsForm.heartRate),
      systolicBp: num(vitalsForm.systolicBp),
      diastolicBp: num(vitalsForm.diastolicBp),
      spo2: num(vitalsForm.spo2),
      respiratoryRate: num(vitalsForm.respiratoryRate),
      temperatureC: num(vitalsForm.temperatureC),
      gcs: num(vitalsForm.gcs),
      bloodGlucoseMgdl: num(vitalsForm.bloodGlucoseMgdl),
      notes: vitalsForm.notes.trim() || undefined,
      enteredByQualified: qualified,
    };
    const hasAny = [
      payload.heartRate, payload.systolicBp, payload.diastolicBp, payload.spo2,
      payload.respiratoryRate, payload.temperatureC, payload.gcs, payload.bloodGlucoseMgdl,
    ].some((x) => x !== undefined);
    if (!hasAny) {
      toast.error("Enter at least one vital sign.");
      return;
    }
    if (!qualified) {
      toast.error("Confirm that you are qualified to record vitals.");
      return;
    }
    setVitalsBusy(true);
    try {
      await convex.mutation(api.lifecycle.recordVitals, payload);
      toast.success("Vitals recorded");
      setVitalsForm({
        heartRate: "", systolicBp: "", diastolicBp: "", spo2: "",
        respiratoryRate: "", temperatureC: "", gcs: "", bloodGlucoseMgdl: "", notes: "",
      });
      setQualified(false);
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record vitals.");
    } finally {
      setVitalsBusy(false);
    }
  }

  async function revokeLink(tokenId: string) {
    setBusy(`revoke-${tokenId}`);
    try {
      await convex.mutation(api.lifecycle.revokeFamilyToken, {
        tokenId: tokenId as Id<"familyAccessTokens">,
      });
      toast.success("Family link revoked");
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not revoke the family link.");
    } finally {
      setBusy(null);
    }
  }

  async function createFamilyLink() {
    setBusy("family");
    try {
      const data = await convex.action(api.lifecycle.createFamilyToken, {
        caseId: detail.id as Id<"emergencyCases">,
        hours: 72,
        label: "Family",
      });
      const url = `${window.location.origin}/track/${data.token}`;
      await navigator.clipboard.writeText(url).catch(() => undefined);
      toast.success("Family link created and copied", { description: url });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the family link.");
    } finally {
      setBusy(null);
    }
  }

  const nextActions = useMemo(() => {
    const s = detail.status as CaseStatus;
    const actions: Array<{ label: string; to: CaseStatus; variant?: "primary" | "secondary" | "danger" }> = [];
    if (s === "AMBULANCE_ASSIGNED") actions.push({ label: "Crew en route to scene", to: "EN_ROUTE_TO_SCENE" });
    if (s === "EN_ROUTE_TO_SCENE") actions.push({ label: "Patient onboard", to: "PATIENT_ONBOARD" });
    if (s === "PATIENT_ONBOARD") actions.push({ label: "En route to hospital", to: "EN_ROUTE_TO_HOSPITAL" });
    if (s === "EN_ROUTE_TO_HOSPITAL") actions.push({ label: "Arrived at hospital", to: "ARRIVED" });
    if (s === "HANDOFF_COMPLETED" && canDispatch) actions.push({ label: "Close case", to: "CLOSED", variant: "secondary" });
    return actions;
  }, [detail.status, canDispatch]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/case-tracking" className="text-[12px] font-medium text-[var(--color-plum-400)] hover:text-[var(--color-plum)]">
              Case tracking
            </Link>
            <span className="text-[var(--color-plum-400)]">/</span>
            <span className="font-mono text-[12px] font-semibold text-[var(--color-plum)]">{detail.caseNumber}</span>
          </div>
          <h1 className="mt-1 flex flex-wrap items-center gap-2.5 text-h1 text-[var(--color-plum)]">
            <span className="inline-block size-3 rounded-full" style={{ background: cat.color }} />
            {cat.label}
            <StatusPill
              label={CASE_STATUS_LABEL[detail.status as CaseStatus] ?? detail.status}
              fg="var(--color-plum)"
              bg="var(--color-lavender-soft)"
            />
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--color-plum-600)]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" /> {detail.address ?? `${detail.lat?.toFixed(4)}, ${detail.lon?.toFixed(4)}`}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" /> created {clockTime(detail.createdAt)} · updated {relativeTime(detail.updatedAt, nowMs)}
            </span>
            {detail.wardCode && <Badge fg="var(--color-plum)" bg="var(--color-tile)">Ward {detail.wardCode}</Badge>}
            {detail.provenance === "simulated" && <Badge fg="#D69A45" bg="#FBF3E6">Simulated record</Badge>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canDispatch && detail.status !== "CLOSED" && detail.status !== "CANCELLED" && (
            <Button variant="secondary" size="sm" onClick={createFamilyLink} loading={busy === "family"}>
              Family link
            </Button>
          )}
          {nextActions.map((a) => (
            <Button key={a.to} size="sm" variant={a.variant ?? "primary"} onClick={() => transition(a.to)} loading={busy === "transition_case"}>
              {a.label}
            </Button>
          ))}
        </div>
      </div>

      {detail.status === "REROUTING" && (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-tile)] bg-[var(--color-unavailable-soft)] px-3.5 py-2.5 text-[12.5px] text-[var(--color-unavailable)]">
          <ShieldAlert className="size-4" />
          The receiving hospital declined this patient. Re-run matching and approve a new destination.
        </div>
      )}
      {detail.reviewReason && (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-tile)] bg-[var(--color-limited-soft)] px-3.5 py-2.5 text-[12.5px] text-[var(--color-limited)]">
          <AlertTriangle className="size-4" /> Flagged for review: {detail.reviewReason}
          <Button size="sm" variant="secondary" onClick={() => setTab("matching")}>Review alternatives</Button>
        </div>
      )}

      {/* Summary strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile
          icon={<Building2 className="size-4" />}
          label="Destination"
          value={activeHospitalAssignment?.hospitals?.short_name ?? activeHospitalAssignment?.hospitals?.name ?? "Not selected"}
          sub={
            activeHospitalAssignment
              ? `${activeHospitalAssignment.status === "confirmed" ? "Confirmed" : "Awaiting confirmation"} · ETA ${formatMinutes(activeHospitalAssignment.eta_minutes)}`
              : "Approve a hospital below"
          }
        />
        <SummaryTile
          icon={<Ambulance className="size-4" />}
          label="Ambulance"
          value={activeAmbulanceAssignment?.ambulances?.call_sign ?? "Not assigned"}
          sub={
            activeAmbulanceAssignment
              ? `${activeAmbulanceAssignment.status.replace("_", " ")} · scene ETA ${formatMinutes(activeAmbulanceAssignment.eta_to_scene_minutes)}`
              : "Assign a vehicle below"
          }
        />
        <SummaryTile
          icon={<Bell className="size-4" />}
          label="Pre-alert"
          value={activePreAlert ? (PRE_ALERT_STATUS_META[activePreAlert.status]?.label ?? activePreAlert.status) : "Not sent"}
          sub={activePreAlert ? `ETA ${clockTime(activePreAlert.eta_at)}` : "Send after destination approval"}
        />
        <SummaryTile
          icon={<Clock className="size-4" />}
          label="Hospital ETA"
          value={detail.etaAt ? clockTime(detail.etaAt) : "—"}
          sub={detail.etaUpdatedAt ? `updated ${relativeTime(detail.etaUpdatedAt, nowMs)}` : "No ETA recorded"}
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-hairline)] pb-2">
        {[
          { key: "matching", label: "Hospital matching", icon: Building2 },
          { key: "dispatch", label: "Dispatch", icon: Ambulance },
          { key: "prealert", label: "Pre-alert & handoff", icon: Bell },
          { key: "patient", label: "Patient & vitals", icon: Activity },
          { key: "timeline", label: "Timeline", icon: Clock },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key as typeof tab)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium",
                tab === t.key ? "bg-[var(--color-plum)] text-white" : "text-[var(--color-plum-600)] hover:bg-[var(--color-lavender-soft)]",
              )}
            >
              <Icon className="size-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "matching" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader
              title="Candidate hospitals"
              subtitle={
                match
                  ? `${match.candidates.length} within ${match.radiusM / 1000} km · ranked by ETA and confirmed readiness`
                  : "Matching has not run for this case"
              }
              action={
                match ? (
                  <Badge fg={match.routing.degraded ? "#C65B5B" : "#43866A"} bg={match.routing.degraded ? "#FBECEC" : "#E6F1EC"}>
                    {match.routing.degraded
                      ? "Routing degraded"
                      : match.routing.trafficAware
                        ? "Live traffic routing"
                        : match.routing.conditions?.applied
                          ? "Road network + peak/weather estimate"
                          : "Road-network routing"}
                  </Badge>
                ) : null
              }
            />
            {match?.routing.incidentFeed && (
              <p className="px-4 pb-2 text-[10.5px] text-[var(--color-plum-600)]">
                {match.routing.incidentFeed === "available"
                  ? "Provider-reported road closures included using approximate buffers."
                  : "Live closure feed unavailable. Only stored hazards are checked."}
              </p>
            )}
            {match?.routing.conditions && (
              <p className="px-4 pb-2 text-[10.5px] leading-relaxed text-[var(--color-plum-400)]">
                ETA conditions: {match.routing.conditions.notes.join(" · ")}
              </p>
            )}
            {!match || match.candidates.length === 0 ? (
              <EmptyState
                title="No candidates"
                description="No hospital within the search radius could be evaluated. Widen the radius or review the requirements."
                icon={<Building2 className="size-6" />}
              />
            ) : (
              <div className="space-y-2 px-4 pb-4">
                {match.candidates.map((c) => {
                  const meta = READINESS_META[c.readiness.level] ?? READINESS_META.unknown;
                  const isDest = c.hospital_id === detail.destinationHospitalId;
                  return (
                    <div
                      key={c.hospital_id}
                      className={cn(
                        "rounded-[var(--radius-tile)] border p-3",
                        isDest ? "border-[var(--color-plum)] bg-[var(--color-lavender-soft)]" : "border-[var(--color-hairline)] bg-[var(--color-card-primary)]",
                        !c.eligible && "opacity-80",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {c.rank ? (
                              <span className="grid size-5 place-items-center rounded-full bg-[var(--color-plum)] text-[10px] font-bold text-white">
                                {c.rank}
                              </span>
                            ) : (
                              <span className="grid size-5 place-items-center rounded-full bg-[var(--color-tile)] text-[10px] font-bold text-[var(--color-plum-400)]">
                                —
                              </span>
                            )}
                            <p className="truncate text-[13.5px] font-semibold text-[var(--color-plum)]">
                              {c.short_name ?? c.name}
                            </p>
                            <StatusPill label={meta.label} fg={meta.fg} bg={meta.bg} />
                            {c.eligibility === "requires_confirmation" && (
                              <Badge fg="#D69A45" bg="#FBF3E6">Needs confirmation</Badge>
                            )}
                            {c.eligibility === "ineligible" && (
                              <Badge fg="#C65B5B" bg="#FBECEC">Ineligible</Badge>
                            )}
                            {c.route_blocked && <Badge fg="#C65B5B" bg="#FBECEC">Route blocked / unverified</Badge>}
                            {c.hazard_delay_minutes > 0 && (
                              <Badge fg="#D69A45" bg="#FBF3E6">+{c.hazard_delay_minutes} min hazard delay</Badge>
                            )}
                            {c.condition_delay_minutes > 0 && (
                              <Badge fg="#6B7FA3" bg="#EEF2F8">
                                +{c.condition_delay_minutes} min peak/weather
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 text-[11.5px] text-[var(--color-plum-600)]">
                            {c.locality ?? c.ward_code ?? "Mumbai"} · {formatDistance(c.distance_km)} by road ·{" "}
                            <span className="tnum">{formatMinutes(c.eta_minutes)}</span> ETA ·{" "}
                            {c.hospital_type.replace("_", " ")}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {canDispatch && !isDest && !c.route_blocked && (
                            <Button
                              size="sm"
                              variant={c.eligible ? "primary" : "secondary"}
                              onClick={() => (c.eligible ? void approve(c.hospital_id, c) : setOverrideTarget(c))}
                              loading={busy === "approve_destination"}
                            >
                              {c.eligible ? "Approve" : "Override"}
                            </Button>
                          )}
                          {isDest && (
                            <Badge fg="var(--color-plum)" bg="white">
                              <Check className="mr-1 size-3" /> Selected
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Why */}
                      <p className="mt-2 rounded-lg bg-[var(--color-canvas)] px-2.5 py-1.5 text-[11px] leading-relaxed text-[var(--color-plum-600)]">
                        <span className="font-semibold text-[var(--color-plum-800)]">Why: </span>
                        {c.rank_reason}
                      </p>

                      {/* Requirement verdicts */}
                      <div className="mt-2 flex flex-wrap gap-1">
                        {c.readiness.items.map((it) => (
                          <span
                            key={it.key}
                            title={`${it.reason ?? ""} (${it.provenance}${it.verified ? ", verified" : ""})`}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium",
                              it.verdict === "met" && "bg-[var(--color-ready-soft)] text-[var(--color-ready)]",
                              it.verdict === "not_met" && "bg-[var(--color-unavailable-soft)] text-[var(--color-unavailable)]",
                              it.verdict === "unknown" && "bg-[var(--color-unknown-soft)] text-[var(--color-unknown)]",
                              it.verdict === "stale" && "bg-[var(--color-unknown-soft)] text-[var(--color-unknown)]",
                            )}
                          >
                            {it.verdict === "met" ? <Check className="size-2.5" /> : it.verdict === "not_met" ? <X className="size-2.5" /> : <AlertTriangle className="size-2.5" />}
                            {it.key.replace(/_/g, " ")}
                            {it.verdict === "met" && it.available !== null ? ` ${it.available}` : ""}
                          </span>
                        ))}
                      </div>
                      <p className="mt-1.5 text-[10.5px] text-[var(--color-plum-400)]">
                        Data: {c.readiness.confidence} · last reported {relativeTime(c.readiness.last_reported_at, nowMs)} ·
                        threshold {c.readiness.freshness_threshold_minutes} min
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="space-y-3">
            <EmergencyMap
              markers={markers}
              routes={routesForMap}
              polygons={areas}
              fitTo={fitTo}
              className="h-[360px] w-full"
            />
            {areas.length > 0 && (
              <p className="px-1 text-[10.5px] text-[var(--color-plum-400)]">
                {reachSource === "tomtom"
                  ? "Shaded area: 15-minute drive from the incident with live traffic (TomTom Reachable Range)."
                  : "Shaded area: 15-minute drive from the incident on the road network (Valhalla isochrone, not traffic-aware)."}
              </p>
            )}
            <Card className="p-4">
              <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Requirements for this case</p>
              <ul className="mt-2 space-y-1">
                {requirements.map((r) => (
                  <li key={r.key} className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="text-[var(--color-plum-800)]">{r.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        r.level === "essential"
                          ? "bg-[var(--color-unavailable-soft)] text-[var(--color-unavailable)]"
                          : "bg-[var(--color-tile)] text-[var(--color-plum-600)]",
                      )}
                    >
                      {r.level}
                      {r.kind === "bed" || r.kind === "equipment" ? ` ×${r.min}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[10.5px] leading-relaxed text-[var(--color-plum-400)]">
                Template defaults are not clinically validated. Unknown capacity is never treated as available.
              </p>
            </Card>
          </div>
        </div>
      )}

      {tab === "dispatch" && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader
              title="Ambulance assignment"
              subtitle={`Available vehicles, nearest first by scene ETA${ambulanceEtas ? ` · ${ambulanceEtaNote}` : ""}`}
            />
            <div className="space-y-1.5 px-4 pb-4">
              {availableAmbulances.length === 0 ? (
                <EmptyState title="No ambulances available" description="Every vehicle is committed, offline or out of service." icon={<Ambulance className="size-6" />} />
              ) : (
                availableAmbulances.map(({ ambulance: a, eta }) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[12.5px] font-semibold text-[var(--color-plum)]">{a.call_sign}</p>
                      <p className="text-[11px] text-[var(--color-plum-600)]">
                        {VEHICLE_CATEGORY_LABEL[a.vehicle_category] ?? a.vehicle_category} · {a.base_name ?? "Depot"} ·{" "}
                        {a.gps_status === "ok" ? `GPS ${relativeTime(a.last_location_at, nowMs)}` : `GPS ${a.gps_status}`}
                      </p>
                      <p className="tnum text-[11px] text-[var(--color-plum-600)]">
                        {eta
                          ? `Scene ETA ${eta.etaMinutes} min · ${formatDistance(eta.distanceKm)}`
                          : "Scene ETA unavailable"}
                      </p>
                    </div>
                    {canDispatch && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => assign(a.id, eta?.etaMinutes ?? null)}
                        loading={busy === "assign_ambulance"}
                        disabled={detail.status === "CLOSED" || detail.status === "CANCELLED"}
                      >
                        Assign
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Assignment history" subtitle="Every assignment, acceptance and decline" />
            <div className="space-y-2 px-4 pb-4">
              {ambulanceAssignments.length === 0 ? (
                <EmptyState title="No assignments yet" description="Assign a vehicle to start the dispatch chain." />
              ) : (
                ambulanceAssignments.map((a) => (
                  <div key={a.id} className="rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-[12px] font-semibold text-[var(--color-plum)]">
                        {a.ambulances?.call_sign ?? a.ambulance_id.slice(0, 8)}
                      </p>
                      <Badge
                        fg={a.status === "accepted" ? "#43866A" : a.status === "declined" ? "#C65B5B" : "#D69A45"}
                        bg={a.status === "accepted" ? "#E6F1EC" : a.status === "declined" ? "#FBECEC" : "#FBF3E6"}
                      >
                        {a.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--color-plum-600)]">
                      assigned {clockTime(a.created_at)}
                      {a.accepted_at ? ` · accepted ${clockTime(a.accepted_at)}` : ""}
                      {a.decline_reason ? ` · ${a.decline_reason}` : ""}
                    </p>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Family tracking links" subtitle="Share journey status only. Links expire automatically." />
            <div className="space-y-1.5 px-4 pb-4">
              {familyLinks.length === 0 ? (
                <EmptyState title="No family links" description="Create a link from the case header. A new link is copied to your clipboard." />
              ) : (
                familyLinks.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-[var(--color-plum)]">
                        {l.label ?? "Family link"} · <span className="font-normal">{l.status}</span>
                      </p>
                      <p className="text-[11px] text-[var(--color-plum-600)]">
                        expires {fullDateTime(l.expires_at)} IST · viewed {l.view_count} time(s)
                        {l.last_viewed_at ? ` · last viewed ${fullDateTime(l.last_viewed_at)}` : ""}
                      </p>
                    </div>
                    {canDispatch && l.status === "active" && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => revokeLink(l.id)}
                        loading={busy === `revoke-${l.id}`}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === "prealert" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader
              title="Pre-alert"
              subtitle={hospitalName ? `Receiving hospital: ${hospitalName}` : "Approve a destination first"}
              action={
                canDispatch && detail.destinationHospitalId && !activePreAlert ? (
                  <Button size="sm" onClick={sendPreAlert} loading={busy === "create_pre_alert"}>
                    <Bell className="size-3.5" /> Create pre-alert
                  </Button>
                ) : null
              }
            />
            <div className="px-4 pb-4">
              {!activePreAlert ? (
                <EmptyState
                  title="No pre-alert record"
                  description="Create a structured pre-alert record after approving a destination."
                  icon={<Bell className="size-6" />}
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill
                      label={PRE_ALERT_STATUS_META[activePreAlert.status]?.label ?? activePreAlert.status}
                      fg={PRE_ALERT_STATUS_META[activePreAlert.status]?.fg ?? "var(--color-plum)"}
                      bg={PRE_ALERT_STATUS_META[activePreAlert.status]?.bg ?? "var(--color-tile)"}
                    />
                    <span className="text-[12px] text-[var(--color-plum-600)]">
                      ETA {clockTime(activePreAlert.eta_at)}
                      {activePreAlert.previous_eta_at ? ` (was ${clockTime(activePreAlert.previous_eta_at)})` : ""}
                    </span>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <InfoBlock label="Required facilities" items={activePreAlert.required_facilities} />
                    <InfoBlock label="Required specialists" items={activePreAlert.required_specialists} />
                  </div>

                  <PreAlertReviewNotice createdAt={activePreAlert.created_at} updatedAt={activePreAlert.eta_updated_at} active={!["REJECTED", "EXPIRED", "CANCELLED"].includes(activePreAlert.status)} />
                  <p className="text-[11.5px] text-[var(--color-plum-600)]">A SENT record does not verify external delivery. Hospital acknowledgement is shown separately.</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ["Sent", activePreAlert.sent_at],
                      ["Acknowledged", activePreAlert.acknowledged_at],
                      ["Accepted", activePreAlert.accepted_at],
                      ["Preparing", activePreAlert.preparing_at],
                    ].map(([label, at]) => (
                      <div key={label as string} className="rounded-lg bg-[var(--color-canvas)] px-2 py-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">{label}</p>
                        <p className="text-[11.5px] tnum text-[var(--color-plum)]">{at ? clockTime(at as string) : "—"}</p>
                      </div>
                    ))}
                  </div>

                  {canHospital && canReadyPre && (
                    <div className="flex flex-wrap gap-2 border-t border-[var(--color-hairline)] pt-3">
                      {canAcceptPre && (
                        <Button size="sm" onClick={() => respondPreAlert("accepted", "We can receive this patient")} loading={busy === "ack_pre_alert"}>
                          <CheckCircle2 className="size-3.5" /> Accept patient
                        </Button>
                      )}
                      {canPreparePre && (
                        <Button size="sm" variant="secondary" onClick={() => respondPreAlert("preparing")} loading={busy === "ack_pre_alert"}>
                          Preparing
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => respondPreAlert("ready")} loading={busy === "ack_pre_alert"}>
                        Team ready
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => setRejectOpen(true)}>
                        <XCircle className="size-3.5" /> Decline
                      </Button>
                    </div>
                  )}

                  {canHospital && activePreAlert.status === "READY" && detail.status === "ARRIVED" && (
                    <Button size="sm" variant="danger" onClick={() => setRejectOpen(true)}>Report no capacity on arrival</Button>
                  )}
                  {activePreAlert.rejection_reason && (
                    <p className="rounded-lg bg-[var(--color-unavailable-soft)] px-2.5 py-1.5 text-[11.5px] text-[var(--color-unavailable)]">
                      Declined: {activePreAlert.rejection_reason}
                    </p>
                  )}
                </div>
              )}
            </div>
          </Card>

          <div className="space-y-3">
            <Card className="p-4">
              <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Update ETA</p>
              <p className="mt-0.5 text-[11px] text-[var(--color-plum-400)]">
                A material change notifies the receiving hospital and records the previous ETA.
              </p>
              <div className="mt-2 flex items-end gap-2">
                <div className="flex-1">
                  <Label htmlFor="eta">New arrival date and time (IST)</Label>
                  <Input id="eta" type="datetime-local" value={etaValue} onChange={(e) => setEtaValue(e.target.value)} />
                </div>
                <Button size="sm" variant="secondary" onClick={updateEta} loading={busy === "update_case_eta"} disabled={!etaValue}>
                  Update
                </Button>
              </div>
            </Card>

            <Card className="p-4">
              <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Clinical handoff</p>
              {handoff ? (
                <p className="mt-1 text-[11.5px] text-[var(--color-plum-600)]">
                  Status: {String(handoff.handoff_status)} · recorded {clockTime(handoff.handoff_at as string)}
                </p>
              ) : (
                <p className="mt-1 text-[11.5px] text-[var(--color-plum-400)]">Not started.</p>
              )}
              <div className="mt-2 space-y-2">
                <Input placeholder="Receiving clinician" value={handoffClinician} onChange={(e) => setHandoffClinician(e.target.value)} />
                <Textarea placeholder="Handoff notes" value={handoffNotes} onChange={(e) => setHandoffNotes(e.target.value)} className="min-h-[60px]" />
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => recordHandoff(false)} loading={busy === "record_handoff"}>
                    Start handoff
                  </Button>
                  <Button size="sm" onClick={() => recordHandoff(true)} loading={busy === "record_handoff"}>
                    Complete handoff
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "patient" && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader title="Patient identity" subtitle="Restricted. Each view is written to the audit log." />
            <div className="px-4 pb-4">
              {!detail.canViewIdentity ? (
                <p className="text-[11.5px] text-[var(--color-plum-600)]">
                  Your role cannot view patient identity for this case.
                </p>
              ) : !identityLoaded ? (
                <Button size="sm" variant="secondary" onClick={viewIdentity} loading={identityBusy}>
                  Show patient identity
                </Button>
              ) : identity ? (
                <dl className="space-y-1.5 text-[12px]">
                  {[
                    ["Patient name", identity.patient_name],
                    ["Caller", identity.caller_name],
                    ["Caller phone", identity.caller_phone],
                    ["Relation", identity.relation_to_patient],
                    ["Notes", identity.notes],
                  ].map(([label, value]) => (
                    <div key={label as string} className="flex justify-between gap-3">
                      <dt className="text-[var(--color-plum-400)]">{label}</dt>
                      <dd className="text-right font-medium text-[var(--color-plum)]">{value || "—"}</dd>
                    </div>
                  ))}
                  <p className="pt-1 text-[10.5px] text-[var(--color-plum-400)]">
                    Updated {fullDateTime(identity.updated_at)} IST
                  </p>
                </dl>
              ) : (
                <p className="text-[11.5px] text-[var(--color-plum-600)]">No identity details are recorded for this case.</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Record vitals" subtitle="Entered by a qualified clinician. Values are checked on the server." />
            <div className="space-y-2 px-4 pb-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {([
                  ["heartRate", "Heart rate", "bpm"],
                  ["systolicBp", "Systolic BP", "mmHg"],
                  ["diastolicBp", "Diastolic BP", "mmHg"],
                  ["spo2", "SpO2", "%"],
                  ["respiratoryRate", "Resp. rate", "/min"],
                  ["temperatureC", "Temp", "°C"],
                  ["gcs", "GCS", "3-15"],
                  ["bloodGlucoseMgdl", "Glucose", "mg/dL"],
                ] as Array<[keyof typeof vitalsForm, string, string]>).map(([key, label, unit]) => (
                  <div key={key}>
                    <Label htmlFor={`v-${key}`}>{label} ({unit})</Label>
                    <Input
                      id={`v-${key}`}
                      type="number"
                      step="any"
                      value={vitalsForm[key]}
                      onChange={(e) => setVitalsForm((f) => ({ ...f, [key]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
              <Textarea
                placeholder="Notes (optional)"
                value={vitalsForm.notes}
                onChange={(e) => setVitalsForm((f) => ({ ...f, notes: e.target.value }))}
                className="min-h-[50px]"
              />
              <label className="flex items-center gap-2 text-[11.5px] text-[var(--color-plum-700,#F1F5F9)]">
                <input type="checkbox" checked={qualified} onChange={(e) => setQualified(e.target.checked)} />
                I am a qualified clinician recording these vitals.
              </label>
              <Button size="sm" onClick={submitVitals} loading={vitalsBusy}>
                Save vitals
              </Button>
            </div>
          </Card>

          <Card className="xl:col-span-2">
            <CardHeader title="Vitals history" subtitle="Newest first" />
            <div className="space-y-1.5 px-4 pb-4">
              {vitals.length === 0 ? (
                <EmptyState title="No vitals recorded" description="Recorded vitals appear here with time and author." />
              ) : (
                vitals.map((v) => (
                  <div key={v.id} className="rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11.5px] text-[var(--color-plum-800)]">
                        {[
                          v.heart_rate !== null ? `HR ${v.heart_rate}` : null,
                          v.systolic_bp !== null || v.diastolic_bp !== null
                            ? `BP ${v.systolic_bp ?? "—"}/${v.diastolic_bp ?? "—"}` : null,
                          v.spo2 !== null ? `SpO2 ${v.spo2}%` : null,
                          v.respiratory_rate !== null ? `RR ${v.respiratory_rate}` : null,
                          v.temperature_c !== null ? `Temp ${v.temperature_c}°C` : null,
                          v.gcs !== null ? `GCS ${v.gcs}` : null,
                          v.blood_glucose_mgdl !== null ? `Glucose ${v.blood_glucose_mgdl}` : null,
                        ].filter(Boolean).join(" · ")}
                      </p>
                      <span className="text-[10.5px] tnum text-[var(--color-plum-400)]">{fullDateTime(v.recorded_at)} IST</span>
                    </div>
                    <p className="text-[10.5px] text-[var(--color-plum-400)]">
                      {v.recorded_by_label ?? "Unknown user"}
                      {v.notes ? ` · ${v.notes}` : ""}
                    </p>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === "timeline" && (
        <div className="space-y-4">
          <Card>
            <CardHeader title="Case timeline" subtitle="Every action, attributed and timestamped" />
            <ol className="space-y-0 px-5 pb-5">
              {timeline.map((e) => (
                <li key={e.id} className="relative border-l border-[var(--color-hairline)] pb-3 pl-5 last:pb-0">
                  <span className="absolute -left-[5px] top-1.5 size-2.5 rounded-full border-2 border-white bg-[var(--color-plum)]" />
                  <p className="text-[12.5px] font-medium text-[var(--color-plum)]">
                    {e.event_type.replace(/_/g, " ")}
                    {e.to_status ? ` → ${CASE_STATUS_LABEL[e.to_status as CaseStatus] ?? e.to_status}` : ""}
                  </p>
                  <p className="text-[11px] text-[var(--color-plum-600)]">
                    {clockTime(e.created_at)} · {e.actor_label ?? "System"}
                  </p>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <CardHeader title="Matching runs" subtitle="Each recorded hospital matching attempt" />
            <div className="space-y-1.5 px-4 pb-4">
              {matchingRuns.length === 0 ? (
                <EmptyState title="No matching runs recorded" description="Runs are recorded when matching runs on this case." />
              ) : (
                matchingRuns.map((r) => (
                  <div key={r.id} className="rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[12px] font-semibold text-[var(--color-plum)]">
                        {r.recommended_hospital_name ?? "No recommendation"}
                      </p>
                      <span className="text-[10.5px] tnum text-[var(--color-plum-400)]">{fullDateTime(r.run_at)} IST</span>
                    </div>
                    <p className="text-[11px] text-[var(--color-plum-600)]">
                      {r.candidates_count} candidates · {r.eligible_count} eligible · radius {r.radius_m / 1000} km
                      {r.routing_provider ? ` · ${r.routing_provider}` : ""}
                    </p>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Route snapshots" subtitle="Recorded route estimates for each leg" />
            <div className="space-y-1.5 px-4 pb-4">
              {routes.length === 0 ? (
                <EmptyState title="No route snapshots" description="Snapshots are recorded when matching selects a route." />
              ) : (
                routes.map((r) => {
                  const hz = r.hazards_considered ?? [];
                  return (
                    <div key={r.id} className="rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[12px] font-semibold text-[var(--color-plum)]">
                          {r.leg.replace(/_/g, " ")} · {formatMinutes(r.duration_s ? r.duration_s / 60 : null)} ETA
                        </p>
                        <span className="text-[10.5px] tnum text-[var(--color-plum-400)]">{fullDateTime(r.computed_at)} IST</span>
                      </div>
                      <p className="text-[11px] text-[var(--color-plum-600)]">
                        {r.provider} · {r.traffic_aware ? "traffic-aware" : "not traffic-aware"} · {""}
                        {r.is_current ? "current" : "superseded"}
                        {hz.length > 0
                          ? ` · hazards: ${hz.map((h) => h.title).filter(Boolean).join(", ")}`
                          : " · no hazards on route"}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Reject dialog */}
      {rejectOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[var(--color-plum)]/40 p-4">
          <Card className="w-full max-w-md p-5">
            <h3 className="text-h3 text-[var(--color-plum)]">Decline this patient</h3>
            <p className="mt-1 text-[12.5px] text-[var(--color-plum-600)]">
              The reason is shown to dispatch for reassessment. If the patient has arrived, the case requires clinical review before a transfer.
            </p>
            <div className="mt-3">
              <Label htmlFor="reason">Reason</Label>
              <Textarea id="reason" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. No ICU bed available for a cardiac patient" />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setRejectOpen(false)}>Cancel</Button>
              <Button variant="danger" size="sm" onClick={rejectHospital} loading={busy === "reject_hospital"}>
                Decline patient
              </Button>
            </div>
          </Card>
        </div>
      )}

      {overrideTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[var(--color-plum)]/40 p-4">
          <Card className="w-full max-w-md p-5">
            <h3 className="text-h3 text-[var(--color-plum)]">Override hospital eligibility</h3>
            <p className="mt-1 text-[12.5px] text-[var(--color-plum-600)]">
              {overrideTarget.short_name ?? overrideTarget.name} is not currently eligible. The server re-checks
              readiness. Your reason is recorded and shown on the case timeline.
            </p>
            <div className="mt-3">
              <Label htmlFor="override-reason">Override reason</Label>
              <Textarea
                id="override-reason"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="e.g. Patient is unstable; nearest eligible hospital is 30 minutes away"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setOverrideTarget(null)}>
                Cancel
              </Button>
              <Button size="sm" onClick={confirmOverride} loading={busy === "approve_destination"}>
                Approve with override
              </Button>
            </div>
          </Card>
        </div>
      )}

      {pending && (
        <p className="text-[11px] text-[var(--color-plum-400)]">Refreshing case state…</p>
      )}
    </div>
  );
}

function SummaryTile({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <Card className="p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">
        {icon} {label}
      </p>
      <p className="mt-1 truncate text-[14px] font-semibold text-[var(--color-plum)]">{value}</p>
      <p className="mt-0.5 text-[11px] text-[var(--color-plum-600)]">{sub}</p>
    </Card>
  );
}

function InfoBlock({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="rounded-[var(--radius-tile)] bg-[var(--color-canvas)] p-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">{label}</p>
      {items.length === 0 ? (
        <p className="mt-0.5 text-[11.5px] text-[var(--color-plum-400)]">None recorded</p>
      ) : (
        <ul className="mt-1 space-y-0.5">
          {items.map((i) => (
            <li key={i} className="text-[11.5px] text-[var(--color-plum-800)]">· {i}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
