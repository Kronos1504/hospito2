"use client";

import { useEffect, useMemo, useState } from "react";
import { Map as MapIcon, X } from "lucide-react";
import {
  HOSPITAL_STATUS_META,
  type DashboardData,
  type HospitalStatus,
} from "@/lib/public-dashboard";
import { cn } from "@/lib/utils";
import { NetworkMap, type MapKindFilter, type MapSelection } from "./network-map";
import { SelectionDetails } from "./selection-details";

const STATUS_KEYS: HospitalStatus[] = ["ready", "limited", "unavailable", "unknown"];

function ToggleChip({
  active,
  onClick,
  color,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  color?: string;
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
        active
          ? "border-blue-400/50 bg-blue-500/20 text-white"
          : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200",
      )}
    >
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
      {count !== undefined && <span className="tabular-nums text-slate-400">{count}</span>}
    </button>
  );
}

export function FullMapOverlay({
  data,
  nowMs,
  selection,
  onSelect,
  onClose,
  onOpenHospital,
}: {
  data: DashboardData;
  nowMs: number;
  selection: MapSelection;
  onSelect: (selection: MapSelection) => void;
  onClose: () => void;
  onOpenHospital: (id: string) => void;
}) {
  const [kinds, setKinds] = useState<MapKindFilter>({ hospital: true, ambulance: true, emergency: true });
  const [statuses, setStatuses] = useState<Record<HospitalStatus, boolean>>({
    ready: true,
    limited: true,
    unavailable: true,
    unknown: true,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const statusCounts = useMemo(() => {
    const counts: Record<HospitalStatus, number> = { ready: 0, limited: 0, unavailable: 0, unknown: 0 };
    for (const h of data.hospitals) counts[h.status] += 1;
    return counts;
  }, [data.hospitals]);

  const visibleHospitals = kinds.hospital
    ? data.hospitals.filter((h) => statuses[h.status]).length
    : 0;
  const visibleAmbulances = kinds.ambulance ? data.ambulances.length : 0;
  const visibleEmergencies = kinds.emergency ? data.emergencies.length : 0;

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-[#050c1a] text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label="Mumbai emergency network full map"
    >
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.07] bg-[#07152c] px-4 lg:px-5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-500/15 text-blue-400">
          <MapIcon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-semibold text-white">
            Mumbai Emergency Network — Full Map
          </p>
          <p className="hidden truncate text-[11px] text-slate-400 sm:block">
            {data.hospitals.length} hospitals · {data.ambulances.length} ambulances ·{" "}
            {data.emergencies.length} active emergencies shown · simulated capacity &amp; positions
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[12px] font-medium text-slate-200 transition-colors hover:bg-white/[0.09]"
        >
          <X className="size-4" /> Close map
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="relative min-h-0 flex-1">
          <NetworkMap
            hospitals={data.hospitals}
            ambulances={data.ambulances}
            emergencies={data.emergencies}
            showKinds={kinds}
            statusFilter={statuses}
            selection={selection}
            onSelect={onSelect}
            className="h-full w-full"
            showLayerPanel
            focusZoom={14.8}
          />

          {/* Filters */}
          <div className="absolute left-3 top-3 z-10 flex w-fit max-w-[calc(100%-24px)] flex-col gap-1.5 rounded-xl border border-white/10 bg-[#06142b]/92 p-1.5 backdrop-blur">
            <div className="flex flex-wrap items-center gap-1.5">
              <ToggleChip
                active={kinds.hospital}
                onClick={() => setKinds((k) => ({ ...k, hospital: !k.hospital }))}
                color="#22c55e"
                count={data.hospitals.length}
              >
                Hospitals
              </ToggleChip>
              <ToggleChip
                active={kinds.ambulance}
                onClick={() => setKinds((k) => ({ ...k, ambulance: !k.ambulance }))}
                color="#3b82f6"
                count={data.ambulances.length}
              >
                Ambulances
              </ToggleChip>
              <ToggleChip
                active={kinds.emergency}
                onClick={() => setKinds((k) => ({ ...k, emergency: !k.emergency }))}
                color="#ef4444"
                count={data.emergencies.length}
              >
                Emergencies
              </ToggleChip>
            </div>
            {kinds.hospital && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] pt-1.5">
                <span className="pl-1 text-[10px] font-semibold uppercase tracking-[0.07em] text-slate-500">
                  Hospital status
                </span>
                {STATUS_KEYS.map((s) => (
                  <ToggleChip
                    key={s}
                    active={statuses[s]}
                    onClick={() => setStatuses((v) => ({ ...v, [s]: !v[s] }))}
                    color={HOSPITAL_STATUS_META[s].color}
                    count={statusCounts[s]}
                  >
                    {HOSPITAL_STATUS_META[s].label}
                  </ToggleChip>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Detail panel */}
        <aside className="flex max-h-[42vh] w-full shrink-0 flex-col border-t border-white/[0.07] bg-[#07152c] md:max-h-none md:w-[340px] md:border-l md:border-t-0">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
            <h2 className="text-[12.5px] font-semibold text-white">
              {selection ? "Marker details" : "Map overview"}
            </h2>
            {selection && (
              <button
                type="button"
                onClick={() => onSelect(null)}
                className="text-[11px] font-medium text-blue-400 hover:text-blue-300"
              >
                Clear selection
              </button>
            )}
          </div>
          <div className="gh-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3.5">
            {selection ? (
              <SelectionDetails
                data={data}
                selection={selection}
                nowMs={nowMs}
                onOpenHospital={onOpenHospital}
              />
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                    On the map
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {[
                      { label: "Hospitals", value: visibleHospitals, total: data.hospitals.length, color: "#22c55e" },
                      { label: "Ambulances", value: visibleAmbulances, total: data.ambulances.length, color: "#3b82f6" },
                      { label: "Emergencies", value: visibleEmergencies, total: data.emergencies.length, color: "#ef4444" },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-2.5 py-2"
                      >
                        <p className="flex items-center gap-1.5 text-[10px] text-slate-400">
                          <span className="size-1.5 rounded-full" style={{ background: s.color }} />
                          {s.label}
                        </p>
                        <p className="mt-1 text-[17px] font-semibold leading-none text-white tnum">
                          {s.value}
                          <span className="text-[11px] font-medium text-slate-500"> / {s.total}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Hospital readiness
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {STATUS_KEYS.map((s) => (
                      <li key={s} className="flex items-center justify-between text-[12px]">
                        <span className="inline-flex items-center gap-2 text-slate-300">
                          <span
                            className="size-2 rounded-full"
                            style={{ background: HOSPITAL_STATUS_META[s].color }}
                          />
                          {HOSPITAL_STATUS_META[s].label}
                        </span>
                        <span className="font-semibold tabular-nums text-slate-100">
                          {statusCounts[s]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-[11px] leading-relaxed text-slate-400">
                  Select any marker on the map to see its details. Emergency markers show category,
                  severity and general area only — never patient identity.
                </p>
                <p className="text-[10.5px] leading-relaxed text-slate-500">
                  Drag to pan, right-drag (or two fingers) to rotate and tilt. Use the 3D button
                  and +/− controls to change the view, and the Layers panel to toggle routes,
                  landmarks and ward boundaries. Capacity, fleet positions and incident locations are
                  simulated demonstration data.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
