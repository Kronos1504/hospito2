"use client";

import { ArrowRight, Siren } from "lucide-react";
import {
  AMBULANCE_STATUS_META,
  HOSPITAL_STATUS_META,
  SEVERITY_META,
  type DashboardData,
} from "@/lib/public-dashboard";
import { relativeTime } from "@/lib/utils";
import type { MapSelection } from "./network-map";
import { StatusPill } from "./primitives";

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <span className="shrink-0 text-[11px] text-slate-500">{label}</span>
      <span className="text-right text-[11.5px] font-medium text-slate-200">{value}</span>
    </div>
  );
}

export function SelectionDetails({
  data,
  selection,
  nowMs,
  onOpenHospital,
}: {
  data: DashboardData;
  selection: NonNullable<MapSelection>;
  nowMs: number;
  onOpenHospital?: (id: string) => void;
}) {
  if (selection.kind === "hospital") {
    const h = data.hospitals.find((x) => x.id === selection.id);
    if (!h) return <p className="text-[11.5px] text-slate-400">Hospital not found in this snapshot.</p>;
    const meta = HOSPITAL_STATUS_META[h.status];
    return (
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold leading-snug text-white">{h.displayName}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {h.area}, Mumbai · {h.categoryLabel}
            </p>
          </div>
          <StatusPill color={meta.color} label={meta.label} />
        </div>
        <div className="mt-2.5 divide-y divide-white/[0.06] border-y border-white/[0.06]">
          <Fact label="Type" value={h.ownershipLabel} />
          <Fact
            label="ICU beds (simulated)"
            value={h.icuAvailable !== null && h.icuTotal !== null ? `${h.icuAvailable} / ${h.icuTotal}` : "Not reported"}
          />
          <Fact label="Last updated" value={relativeTime(h.lastUpdated, nowMs)} />
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
          Simulated demonstration capacity — not a live hospital feed.
        </p>
        {onOpenHospital && (
          <button
            type="button"
            onClick={() => onOpenHospital(h.id)}
            className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-[11.5px] font-semibold text-white transition-colors hover:bg-blue-500"
          >
            View detailed information <ArrowRight className="size-3.5" />
          </button>
        )}
      </div>
    );
  }

  if (selection.kind === "ambulance") {
    const a = data.ambulances.find((x) => x.id === selection.id);
    if (!a) return <p className="text-[11.5px] text-slate-400">Ambulance not found in this snapshot.</p>;
    const meta = AMBULANCE_STATUS_META[a.status];
    const related = a.caseId ? data.emergencies.find((e) => e.id === a.caseId) : null;
    return (
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold leading-snug text-white">Ambulance {a.code}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">{a.area}, Mumbai</p>
          </div>
          <StatusPill color={meta.color} label={meta.label} />
        </div>
        <div className="mt-2.5 divide-y divide-white/[0.06] border-y border-white/[0.06]">
          <Fact label="Operational status" value={a.statusLabel} />
          <Fact label="Assignment" value={a.assignment ?? "Available for dispatch"} />
          {related && (
            <Fact
              label="Assigned case"
              value={`${related.ref} · ${related.categoryLabel}${related.etaMinutes ? ` · ETA ${related.etaMinutes} min` : ""}`}
            />
          )}
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
          Unit positions are simulated for this demonstration. No patient information is shown.
        </p>
      </div>
    );
  }

  const e = data.emergencies.find((x) => x.id === selection.id);
  if (!e) return <p className="text-[11.5px] text-slate-400">Emergency not found in this snapshot.</p>;
  const sev = SEVERITY_META[e.severity];
  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold leading-snug text-white">
            <Siren className="size-3.5 text-rose-400" /> Emergency {e.ref}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {e.area}, Mumbai · reported {relativeTime(e.reportedAt, nowMs)}
          </p>
        </div>
        <StatusPill color={sev.color} label={sev.label} />
      </div>
      <div className="mt-2.5 divide-y divide-white/[0.06] border-y border-white/[0.06]">
        <Fact label="Category" value={e.categoryLabel} />
        <Fact label="Severity" value={e.severityLabel} />
        <Fact label="Response status" value={e.statusLabel} />
        <Fact label="Receiving hospital" value={e.hospitalName ?? "Destination pending"} />
        <Fact
          label="Ambulance"
          value={
            e.ambulanceCode
              ? `${e.ambulanceCode}${e.etaMinutes ? ` · ETA ${e.etaMinutes} min` : ""}`
              : "Not yet assigned"
          }
        />
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
        Public view: general area only — no patient identity, clinical notes or exact address.
      </p>
    </div>
  );
}
