"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Ambulance,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Cross,
  Info,
  MapPin,
  PhoneCall,
  Radio,
  Siren,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Panel, PanelHeader } from "@/components/public/dashboard/primitives";
import {
  STAGE_LABEL,
  STAGE_ORDER,
  activeStageIndex,
  URGENCY_COLOR,
} from "@/lib/patient/simulation";
import type {
  PatientNotification,
  PatientRequestView,
  TrackingStageKey,
} from "@/lib/patient/types";
import { formatDateTimeIST, formatEta, formatTimeIST, relativeFromAge } from "@/lib/patient/format";
import { EmergencySummaryCard } from "./emergency-summary-card";
import { TrackingMap } from "./tracking-map";

const STAGE_SHORT: Record<TrackingStageKey, string> = {
  received: "Received",
  assigning: "Assigning",
  assigned: "Assigned",
  en_route: "On the way",
  arriving: "Arriving",
  picked_up: "Picked up",
  en_route_hospital: "To hospital",
  handed_over: "Handed over",
};

const STAGE_ICON: Record<TrackingStageKey, typeof Check> = {
  received: Radio,
  assigning: Ambulance,
  assigned: Check,
  en_route: Ambulance,
  arriving: MapPin,
  picked_up: Ambulance,
  en_route_hospital: Building2,
  handed_over: Cross,
};

function NotificationIcon({ tone }: { tone: PatientNotification["tone"] }) {
  if (tone === "critical") return <Siren className="size-4" />;
  if (tone === "warning") return <AlertTriangle className="size-4" />;
  if (tone === "success") return <CheckCircle2 className="size-4" />;
  return <Info className="size-4" />;
}

const NOTIFICATION_TONE: Record<PatientNotification["tone"], string> = {
  info: "border-blue-400/30 bg-blue-500/10 text-blue-200",
  success: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
  warning: "border-amber-400/40 bg-amber-500/10 text-amber-200",
  critical: "border-rose-400/40 bg-rose-500/10 text-rose-200",
};

function StageTracker({ activeStage }: { activeStage: TrackingStageKey }) {
  const activeIndex = activeStageIndex(activeStage);
  return (
    <ol className="gh-scroll flex min-w-[640px] items-start gap-0 px-1 pb-1 sm:min-w-0" aria-label="Emergency progress">
      {STAGE_ORDER.map((stage, index) => {
        const done = index < activeIndex;
        const active = index === activeIndex;
        const Icon = done ? Check : STAGE_ICON[stage];
        return (
          <li key={stage} className="flex min-w-0 flex-1 flex-col items-center text-center">
            <div className="flex w-full items-center">
              <span
                className={cn(
                  "h-[2px] flex-1 transition-colors",
                  index === 0 ? "opacity-0" : done || active ? "bg-blue-500/70" : "bg-white/10",
                )}
                aria-hidden="true"
              />
              <span
                aria-current={active ? "step" : undefined}
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full border text-white transition-all",
                  done && "border-emerald-400/50 bg-emerald-500/20 text-emerald-300",
                  active &&
                    "border-blue-300 bg-[linear-gradient(160deg,#3b82f6,#1d4ed8)] shadow-[0_0_0_4px_rgba(59,130,246,0.25),0_8px_18px_-8px_rgba(37,99,235,0.9)]",
                  !done && !active && "border-white/10 bg-white/[0.03] text-slate-500",
                )}
              >
                <Icon className="size-4" strokeWidth={2.1} />
              </span>
              <span
                className={cn(
                  "h-[2px] flex-1 transition-colors",
                  index === STAGE_ORDER.length - 1 ? "opacity-0" : done ? "bg-blue-500/70" : "bg-white/10",
                )}
                aria-hidden="true"
              />
            </div>
            <span
              className={cn(
                "mt-1.5 px-1 text-[10px] font-medium leading-tight",
                active ? "text-blue-200" : done ? "text-slate-200" : "text-slate-500",
              )}
              title={STAGE_LABEL[stage]}
            >
              {STAGE_SHORT[stage]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function AmbulanceCard({ view }: { view: PatientRequestView }) {
  const amb = view.ambulance;
  if (!amb) {
    return (
      <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-4">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-rose-200">
          <AlertTriangle className="size-4" /> Ambulance unavailable in simulation
        </p>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-rose-100/85">
          No simulated ambulance could be assigned. This demo cannot dispatch a real vehicle.
          Alternative assistance: call the ambulance helpline 108 or the national emergency number
          112 now, or ask someone nearby for help.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href="tel:108"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 text-[12px] font-semibold text-white hover:bg-rose-400"
          >
            <PhoneCall className="size-3.5" /> Call 108 (ambulance)
          </a>
          <a
            href="tel:112"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3.5 text-[12px] font-semibold text-rose-100 hover:bg-rose-500/25"
          >
            <PhoneCall className="size-3.5" /> Call 112
          </a>
        </div>
      </div>
    );
  }

  const etaLabel =
    view.status === "EN_ROUTE_TO_HOSPITAL" || view.status === "PATIENT_PICKED_UP"
      ? "ETA to hospital"
      : view.status === "HANDED_OVER"
        ? "Journey complete"
        : view.status === "ASSIGNED" || view.status === "EN_ROUTE_TO_SCENE" || view.status === "ARRIVING"
          ? "ETA to your location"
          : "Estimated arrival";
  const etaValue = formatEta(amb.etaMinutes, view.status);
  const urgentEta = view.status === "ARRIVING";

  return (
    <div className="rounded-xl border border-[#1c3a63]/70 bg-[#081a33]/80 p-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-blue-400/25 bg-blue-500/15 text-blue-300">
          <Ambulance className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-white">
            Ambulance {amb.code}
          </p>
          <p className="truncate text-[10.5px] text-slate-400">
            Reg. {amb.registration} <span className="text-amber-300/90">(simulated)</span> · {amb.categoryLabel}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-200">
              <span className="size-1.5 rounded-full bg-blue-400" />
              {amb.statusLabel}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.05em] text-amber-300">
              Simulated GPS
            </span>
          </div>
        </div>
        <div className="min-w-[104px] border-white/10 pl-1 text-right sm:border-l sm:pl-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-slate-400">{etaLabel}</p>
          <p
            className={cn(
              "mt-0.5 text-[26px] font-semibold leading-none tnum",
              urgentEta ? "text-amber-300" : "text-emerald-400",
            )}
          >
            {etaValue}
          </p>
          {amb.etaAt && amb.etaMinutes !== null && amb.etaMinutes > 0 && (
            <p className="mt-1 text-[9.5px] text-slate-500">around {formatTimeIST(amb.etaAt)} IST</p>
          )}
        </div>
      </div>
      <div className="mt-3 grid gap-1 border-t border-white/[0.06] pt-2.5 text-[10.5px] text-slate-400 sm:grid-cols-2">
        <p className="truncate">Crew: {amb.crew}</p>
        <p className="sm:text-right">
          Position updated {relativeFromAge(amb.lastUpdateAt, view.now)}
        </p>
      </div>
    </div>
  );
}

export function TrackingView({ view }: { view: PatientRequestView }) {
  const [focus, setFocus] = useState<{ target: "all" | "hospital" | "patient"; nonce: number }>({
    target: "all",
    nonce: 0,
  });
  const requestFocus = (target: "all" | "hospital" | "patient") =>
    setFocus((f) => ({ target, nonce: f.nonce + 1 }));

  const mapRoute = useMemo(() => view.route.geometry, [view.route.geometry]);
  const hospital = view.hospital;
  const amb = view.ambulance;

  return (
    <div className="space-y-4">
      {/* Status + stage tracker */}
      <Panel>
        <PanelHeader
          icon={<Radio className="size-4" />}
          title="Your Emergency Status"
          subtitle={view.statusDetail}
          action={
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-amber-300">
                Simulated
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold",
                  view.status === "AMBULANCE_UNAVAILABLE"
                    ? "border-rose-400/35 bg-rose-500/15 text-rose-200"
                    : view.status === "HANDED_OVER"
                      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                      : "border-emerald-400/30 bg-emerald-500/10 text-emerald-300",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    view.status === "AMBULANCE_UNAVAILABLE" ? "bg-rose-400" : "bg-emerald-400",
                  )}
                />
                {view.status === "HANDED_OVER"
                  ? "Completed"
                  : view.status === "AMBULANCE_UNAVAILABLE"
                    ? "Unavailable"
                    : "Active"}{" "}
                · {view.emergencyId}
              </span>
            </>
          }
        />
        <div className="border-t border-white/[0.05] px-3 pb-3.5 pt-3.5 sm:px-4">
          <div className="overflow-x-auto">
            <StageTracker activeStage={view.activeStage} />
          </div>
          {view.route.simulatedGeometry && (
            <p className="mt-2 text-center text-[9.5px] text-slate-500">
              Route drawn as a straight-line estimate (road routing was unavailable for this request).
            </p>
          )}
        </div>
      </Panel>

      {/* Ambulance + ETA */}
      <AmbulanceCard view={view} />

      {/* Live map */}
      <div className="space-y-2">
        <TrackingMap
          patient={{ lat: view.location.lat, lon: view.location.lon }}
          ambulance={amb ? { lat: amb.lat, lon: amb.lon } : null}
          hospital={hospital ? { lat: hospital.lat, lon: hospital.lon } : null}
          route={mapRoute}
          simulated
          focus={focus}
          className="h-[280px] w-full sm:h-[330px]"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[10px] text-slate-500">
            Ambulance position updates every few seconds along the route. Movement is simulated, not
            live GPS.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => requestFocus("patient")}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-[10.5px] font-medium text-slate-200 hover:bg-white/[0.08]"
            >
              <MapPin className="size-3" /> My location
            </button>
            {hospital && (
              <button
                type="button"
                onClick={() => requestFocus("hospital")}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-[10.5px] font-medium text-slate-200 hover:bg-white/[0.08]"
              >
                <Building2 className="size-3" /> Hospital
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Destination + emergency summary */}
      <div className="grid gap-4 md:grid-cols-2">
        <Panel className="p-3.5">
          <div className="flex items-start gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-300">
              <Building2 className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-slate-400">
                Destination Hospital
              </p>
              {hospital ? (
                <>
                  <p className="mt-0.5 text-[13.5px] font-semibold leading-snug text-white">{hospital.name}</p>
                  <p className="text-[10.5px] text-slate-400">
                    {hospital.area} · {hospital.categoryLabel}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      {hospital.readinessLabel}
                    </span>
                    {hospital.updated ? (
                      <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                        Updated {hospital.updatedAt ? formatTimeIST(hospital.updatedAt) : ""}
                      </span>
                    ) : (
                      <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-200">
                        Destination confirmed
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-300">
                    <Clock className="size-3.5 text-slate-400" />
                    {hospital.confirmedAt && view.status !== "HANDED_OVER"
                      ? `About ${hospital.travelMinutes ?? "—"} min by ambulance (simulated)`
                      : "Journey complete"}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-[12px] leading-relaxed text-amber-200">
                  No hospital destination yet. The simulated dispatcher is checking readiness. If the
                  patient needs urgent care now, call 108 or 112.
                </p>
              )}
            </div>
          </div>
          {hospital && (
            <button
              type="button"
              onClick={() => requestFocus("hospital")}
              className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-blue-400/30 bg-blue-500/10 text-[11.5px] font-semibold text-blue-200 transition-colors hover:bg-blue-500/20"
            >
              <MapPin className="size-3.5" /> View hospital on map
            </button>
          )}
          <p className="mt-2 text-[9.5px] leading-snug text-slate-500">
            Capacity and readiness data are simulated for this demonstration. A pre-alert to the
            hospital is simulated, not sent.
          </p>
        </Panel>

        <EmergencySummaryCard summary={view.summary} compact />
      </div>

      {/* Latest notification */}
      {view.latestNotification && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "flex items-start gap-2.5 rounded-xl border px-3.5 py-3",
            NOTIFICATION_TONE[view.latestNotification.tone],
          )}
        >
          <span className="mt-0.5 shrink-0">
            <NotificationIcon tone={view.latestNotification.tone} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold">{view.latestNotification.title}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed opacity-90">{view.latestNotification.body}</p>
          </div>
          <span className="shrink-0 text-[10px] tnum opacity-70">
            {formatTimeIST(view.latestNotification.at)}
          </span>
        </div>
      )}

      {/* Timeline */}
      <Panel className="p-3.5">
        <p className="flex items-center gap-2 text-[12px] font-semibold text-white">
          <Clock className="size-4 text-blue-300" /> Emergency Timeline
          <span className="ml-auto text-[10px] font-normal text-slate-500">
            All timestamps IST · times shown for the compressed demo
          </span>
        </p>
        <ol className="mt-3 space-y-0">
          {view.timeline.map((entry, index) => {
            const last = index === view.timeline.length - 1;
            return (
              <li key={entry.key} className="relative flex gap-3 pb-3 last:pb-0">
                {!last && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[9px] top-4 h-[calc(100%-8px)] w-[2px] bg-blue-500/25"
                  />
                )}
                <span
                  className={cn(
                    "relative mt-0.5 grid size-[19px] shrink-0 place-items-center rounded-full border",
                    entry.active
                      ? "border-blue-300 bg-blue-500 text-white shadow-[0_0_0_3px_rgba(59,130,246,0.22)]"
                      : "border-emerald-400/50 bg-emerald-500/20 text-emerald-300",
                  )}
                >
                  {entry.active ? <span className="size-1.5 rounded-full bg-white" /> : <Check className="size-3" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-[11.5px]">
                    <span className={cn("tnum", entry.active ? "text-blue-200" : "text-slate-500")}>
                      {formatTimeIST(entry.at)}
                    </span>
                    <span className={cn("font-medium", entry.active ? "text-white" : "text-slate-200")}>
                      {entry.label}
                    </span>
                  </p>
                  {entry.detail && <p className="text-[10.5px] text-slate-400">{entry.detail}</p>}
                  {entry.at < view.now - 1000 && entry.active && (
                    <p className="mt-0.5 text-[9.5px] text-slate-500">{formatDateTimeIST(entry.at)}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[9.5px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full" style={{ background: URGENCY_COLOR[view.urgency] }} />
            Urgency: {view.urgency.toUpperCase()} (assistant assessment, not a diagnosis)
          </span>
          <span>Simulated dispatch · request {view.emergencyId}</span>
        </div>
      </Panel>
    </div>
  );
}
