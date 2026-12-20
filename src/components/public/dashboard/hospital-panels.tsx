"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BedDouble, Building2, MapPin, Plus, Search, X } from "lucide-react";
import {
  HOSPITAL_STATUS_META,
  type HospitalStatus,
  type PublicHospital,
} from "@/lib/public-dashboard";
import { clockTime, cn, dateTime, relativeTime } from "@/lib/utils";
import { EmptyNote, Modal, Panel, PanelHeader, SimulatedBadge, StatusPill } from "./primitives";

const STATUS_FILTERS: Array<{ key: "all" | HospitalStatus; label: string }> = [
  { key: "all", label: "All" },
  { key: "ready", label: "Ready" },
  { key: "limited", label: "Limited" },
  { key: "unavailable", label: "Unavailable" },
  { key: "unknown", label: "Unknown" },
];

const RECEIVING_LABEL: Record<string, string> = {
  accepting: "Accepting patients",
  restricted: "Restricted intake",
  diverting: "Diverting patients",
  unknown: "Not reported",
};

export function HospitalRow({
  hospital,
  onSelect,
  nowMs,
  showArea = true,
}: {
  hospital: PublicHospital;
  onSelect: () => void;
  nowMs: number;
  showArea?: boolean;
}) {
  const meta = HOSPITAL_STATUS_META[hospital.status];
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors hover:bg-white/[0.035] sm:px-5"
    >
      <span
        className="grid size-9 shrink-0 place-items-center rounded-lg border"
        style={{
          color: meta.color,
          background: `${meta.color}1c`,
          borderColor: `${meta.color}33`,
        }}
      >
        <Plus className="size-4" strokeWidth={2.6} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-semibold text-slate-100">
          {hospital.displayName}
        </span>
        <span className="block truncate text-[10.5px] text-slate-400">
          {showArea ? `${hospital.categoryLabel} · ${hospital.area}` : hospital.categoryLabel}
        </span>
      </span>
      <span
        className="inline-flex shrink-0 items-center gap-1.5 text-[10.5px] font-semibold"
        style={{ color: meta.color }}
      >
        <span className="size-1.5 rounded-full" style={{ background: meta.color }} />
        {hospital.statusLabel}
      </span>
      <span className="flex w-[62px] shrink-0 items-center justify-end gap-1.5 whitespace-nowrap text-[11px] tabular-nums text-slate-300">
        {hospital.icuAvailable !== null && hospital.icuTotal !== null
          ? `${hospital.icuAvailable} / ${hospital.icuTotal}`
          : "—"}
        <BedDouble className="size-3.5 shrink-0 text-slate-500" />
      </span>
      <span className="sr-only">Last updated {relativeTime(hospital.lastUpdated, nowMs)}</span>
    </button>
  );
}

export function HospitalNetworkPanel({
  hospitals,
  featuredIds,
  nowMs,
  onSelect,
  onViewAll,
}: {
  hospitals: PublicHospital[];
  featuredIds: string[];
  nowMs: number;
  onSelect: (id: string) => void;
  onViewAll: () => void;
}) {
  const byId = useMemo(() => new Map(hospitals.map((h) => [h.id, h])), [hospitals]);
  const featured = featuredIds.map((id) => byId.get(id)).filter((h): h is PublicHospital => Boolean(h));

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader
        icon={<Building2 className="size-4" />}
        title="Hospital Network"
        subtitle="Prominent hospitals · simulated"
        action={
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-blue-400 transition-colors hover:text-blue-300"
          >
            View All <ArrowRight className="size-3.5" />
          </button>
        }
      />
      {featured.length === 0 ? (
        <div className="px-5 pb-4">
          <EmptyNote>No hospitals available right now.</EmptyNote>
        </div>
      ) : (
        <ul className="flex-1 divide-y divide-white/[0.05] border-t border-white/[0.05]">
          {featured.map((h) => (
            <li key={h.id}>
              <HospitalRow hospital={h} onSelect={() => onSelect(h.id)} nowMs={nowMs} showArea={false} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-auto border-t border-white/[0.05] px-5 py-2.5 text-[10px] leading-relaxed text-slate-500">
        Bed counts and status are simulated demonstration values — not a live hospital feed.
      </p>
    </Panel>
  );
}

export function AllHospitalsModal({
  hospitals,
  nowMs,
  onClose,
  onSelect,
}: {
  hospitals: PublicHospital[];
  nowMs: number;
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  const [status, setStatus] = useState<"all" | HospitalStatus>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const base: Record<"all" | HospitalStatus, number> = {
      all: hospitals.length,
      ready: 0,
      limited: 0,
      unavailable: 0,
      unknown: 0,
    };
    for (const h of hospitals) base[h.status] += 1;
    return base;
  }, [hospitals]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hospitals.filter((h) => {
      if (status !== "all" && h.status !== status) return false;
      if (!q) return true;
      return (
        h.displayName.toLowerCase().includes(q) ||
        h.name.toLowerCase().includes(q) ||
        h.area.toLowerCase().includes(q) ||
        h.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [hospitals, query, status]);

  return (
    <Modal
      title="Hospital Network"
      subtitle={`${hospitals.length} hospitals in Mumbai · simulated demonstration capacity`}
      onClose={onClose}
      size="lg"
    >
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search hospital, area or category…"
            aria-label="Search hospitals"
            className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.04] pl-9 pr-3 text-[12.5px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatus(f.key)}
              aria-pressed={status === f.key}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                status === f.key
                  ? "border-blue-500/60 bg-blue-500/20 text-blue-200"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200",
              )}
            >
              {f.key !== "all" && (
                <span
                  className="size-1.5 rounded-full"
                  style={{ background: HOSPITAL_STATUS_META[f.key].color }}
                />
              )}
              {f.label}
              <span className="tabular-nums text-slate-500">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <ul className="divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.07]">
          {filtered.length === 0 ? (
            <li className="px-4 py-6">
              <EmptyNote>No hospitals match this filter.</EmptyNote>
            </li>
          ) : (
            filtered.map((h) => (
              <li key={h.id}>
                <HospitalRow hospital={h} onSelect={() => onSelect(h.id)} nowMs={nowMs} />
              </li>
            ))
          )}
        </ul>
        <p className="text-[10.5px] leading-relaxed text-slate-500">
          Showing {filtered.length} of {hospitals.length} hospitals. Names and locations are from
          OpenStreetMap; ICU counts, readiness and update times are simulated for this demonstration.
        </p>
      </div>
    </Modal>
  );
}

export function HospitalDetailModal({
  hospital,
  nowMs,
  onClose,
  onBack,
  backLabel = "All hospitals",
  onViewOnMap,
}: {
  hospital: PublicHospital;
  nowMs: number;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  onViewOnMap: () => void;
}) {
  const meta = HOSPITAL_STATUS_META[hospital.status];
  const facts: Array<[string, string]> = [
    ["Category", hospital.categoryLabel],
    ["Ownership", hospital.ownershipLabel],
    ["Receiving status", RECEIVING_LABEL[hospital.receivingStatus] ?? hospital.receivingStatus],
    [
      "ICU beds (simulated)",
      hospital.icuAvailable !== null && hospital.icuTotal !== null
        ? `${hospital.icuAvailable} available of ${hospital.icuTotal}`
        : "Not reported",
    ],
    ["Area", hospital.area],
    ["Last updated", `${relativeTime(hospital.lastUpdated, nowMs)} · ${clockTime(hospital.lastUpdated)} IST`],
  ];

  return (
    <Modal
      title={hospital.displayName}
      subtitle={`${hospital.categoryLabel} · ${hospital.area}, Mumbai`}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[12px] font-medium text-slate-200 hover:bg-white/[0.08]"
            >
              <ArrowLeft className="size-3.5" /> {backLabel}
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onViewOnMap}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-[12px] font-semibold text-white hover:bg-blue-500"
            >
              <MapPin className="size-3.5" /> View on map
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3.5 text-[12px] font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white"
            >
              <X className="size-3.5" /> Close
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill color={meta.color} label={meta.label} className="px-2.5 py-1 text-[11.5px]" />
          <SimulatedBadge />
          {hospital.featured && (
            <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10.5px] font-medium text-slate-300">
              Featured hospital
            </span>
          )}
        </div>
        {hospital.name !== hospital.displayName && (
          <p className="text-[12px] leading-relaxed text-slate-400">
            Registered as <span className="text-slate-200">{hospital.name}</span>
          </p>
        )}
        <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          {facts.map(([k, v]) => (
            <div key={k} className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.07em] text-slate-500">{k}</dt>
              <dd className="mt-1 text-[12.5px] font-medium text-slate-100">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-200/90">
          Demonstration data: capacity, ICU counts, status and update timestamps are simulated for this
          showcase and do not represent a live hospital feed. In an emergency, call 108.
        </p>
        <p className="text-[10.5px] text-slate-500">
          Timestamp shown: {dateTime(hospital.lastUpdated)} IST
        </p>
      </div>
    </Modal>
  );
}
