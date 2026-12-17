"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Ambulance, MapPin, Search, Signal, SignalZero } from "lucide-react";
import { Badge, Card, EmptyState, Input, StatusPill } from "@/components/ui";
import { EmergencyMap, type MapMarker } from "@/components/maps/emergency-map";
import { AMBULANCE_STATUS_META, VEHICLE_CATEGORY_LABEL } from "@/lib/domain";
import { cn, relativeTime } from "@/lib/utils";
import type { FleetVehicle } from "@/lib/data/fleet";

type StatusFilter = "all" | "available" | "committed" | "out_of_service" | "offline";

export function FleetBoard({ fleet, nowIso }: { fleet: FleetVehicle[]; nowIso: string }) {
  const now = new Date(nowIso).getTime();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { available: 0, committed: 0, out_of_service: 0, offline: 0 };
    for (const v of fleet) {
      if (v.status === "available") c.available++;
      else if (["assigned", "en_route_to_scene", "at_scene", "transporting", "at_hospital", "returning"].includes(v.status)) c.committed++;
      else if (v.status === "offline") c.offline++;
      else c.out_of_service++;
    }
    return c;
  }, [fleet]);

  const filtered = useMemo(
    () =>
      fleet.filter((v) => {
        if (filter === "available" && v.status !== "available") return false;
        if (filter === "committed" && !["assigned", "en_route_to_scene", "at_scene", "transporting", "at_hospital", "returning"].includes(v.status)) return false;
        if (filter === "out_of_service" && !["out_of_service", "returning"].includes(v.status)) return false;
        if (filter === "offline" && v.status !== "offline") return false;
        if (q.trim()) {
          const n = q.toLowerCase();
          if (!v.callSign.toLowerCase().includes(n) && !(v.baseName ?? "").toLowerCase().includes(n)) return false;
        }
        return true;
      }),
    [fleet, filter, q],
  );

  const markers: MapMarker[] = useMemo(
    () =>
      filtered
        .filter((v) => v.lat !== null && v.lon !== null)
        .map((v) => ({
          id: v.id,
          lat: v.lat as number,
          lon: v.lon as number,
          kind: "ambulance" as const,
          label: v.callSign,
          color: (AMBULANCE_STATUS_META[v.status] ?? AMBULANCE_STATUS_META.available).fg,
          selected: selected === v.id,
          dimmed: v.gpsStatus === "lost",
          onClick: () => setSelected(v.id),
        })),
    [filtered, selected],
  );

  const sel = filtered.find((v) => v.id === selected) ?? null;

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
          Fleet &amp; dispatch
        </p>
        <h1 className="text-h1 text-[var(--color-plum)]">Ambulance operations</h1>
        <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
          {fleet.length} registered vehicles. Positions are simulated and timestamped — a stale fix is never shown as a
          live position.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { key: "available", label: "Available", value: counts.available, fg: "#43866A", bg: "#E6F1EC" },
          { key: "committed", label: "Committed", value: counts.committed, fg: "#D69A45", bg: "#FBF3E6" },
          { key: "out_of_service", label: "Out of service", value: counts.out_of_service, fg: "#94A3B8", bg: "#F1F5F9" },
          { key: "offline", label: "Offline", value: counts.offline, fg: "#C65B5B", bg: "#FBECEC" },
        ].map((s) => (
          <button
            key={s.key}
            onClick={() => setFilter(filter === s.key ? "all" : (s.key as typeof filter))}
            className={cn(
              "rounded-[var(--radius-tile)] border p-3 text-left",
              filter === s.key ? "border-[var(--color-plum)] bg-[var(--color-lavender-soft)]" : "border-[var(--color-hairline)] bg-[var(--color-card-primary)]",
            )}
          >
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em]" style={{ color: s.fg }}>
              <span className="size-2 rounded-full" style={{ background: s.fg }} /> {s.label}
            </p>
            <p className="mt-1 text-[24px] font-semibold tnum text-[var(--color-plum)]">{s.value}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <Card>
          <div className="flex flex-wrap items-center gap-2 px-4 pt-4 pb-3">
            <div className="relative min-w-[160px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-plum-400)]" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search call sign or depot" className="pl-9" />
            </div>
            {filter !== "all" && (
              <button onClick={() => setFilter("all")} className="text-[11.5px] font-medium text-[var(--color-plum)] underline underline-offset-4">
                Clear
              </button>
            )}
          </div>
          <div className="max-h-[540px] overflow-y-auto px-2 pb-3">
            {filtered.length === 0 ? (
              <EmptyState title="No vehicles match" description="Adjust the filter or search." icon={<Ambulance className="size-6" />} />
            ) : (
              <ul className="space-y-1">
                {filtered.map((v) => {
                  const meta = AMBULANCE_STATUS_META[v.status] ?? AMBULANCE_STATUS_META.available;
                  const stale = v.lastLocationAt ? now - new Date(v.lastLocationAt).getTime() > 15 * 60 * 1000 : true;
                  return (
                    <li key={v.id}>
                      <button
                        onClick={() => setSelected(v.id)}
                        className={cn(
                          "w-full rounded-[var(--radius-tile)] px-2.5 py-2 text-left",
                          selected === v.id ? "bg-[var(--color-lavender-soft)]" : "hover:bg-[var(--color-canvas)]",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono text-[12.5px] font-semibold text-[var(--color-plum)]">{v.callSign}</p>
                            <p className="text-[11px] text-[var(--color-plum-600)]">
                              {VEHICLE_CATEGORY_LABEL[v.category] ?? v.category} · {v.baseName ?? "Depot"}
                            </p>
                          </div>
                          <StatusPill label={meta.label} fg={meta.fg} bg={meta.bg} />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--color-plum-400)]">
                          <span className="inline-flex items-center gap-1">
                            {v.gpsStatus === "lost" ? <SignalZero className="size-3" /> : <Signal className="size-3" />}
                            {v.gpsStatus}
                          </span>
                          <span className={cn(stale && "text-[var(--color-unavailable)]")}>
                            fix {relativeTime(v.lastLocationAt, now)}
                          </span>
                          {v.currentCaseNumber && <span>· {v.currentCaseNumber}</span>}
                          {v.statusNote && <span>· {v.statusNote}</span>}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        <div className="space-y-3">
          <EmergencyMap markers={markers} className="h-[380px] w-full" />
          {sel ? (
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[14px] font-semibold text-[var(--color-plum)]">{sel.callSign}</p>
                  <p className="text-[11.5px] text-[var(--color-plum-600)]">
                    {sel.registration ?? "No registration"} · {sel.operator ?? "Operator unknown"}
                  </p>
                </div>
                <StatusPill
                  label={(AMBULANCE_STATUS_META[sel.status] ?? AMBULANCE_STATUS_META.available).label}
                  fg={(AMBULANCE_STATUS_META[sel.status] ?? AMBULANCE_STATUS_META.available).fg}
                  bg={(AMBULANCE_STATUS_META[sel.status] ?? AMBULANCE_STATUS_META.available).bg}
                />
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-2 text-[11.5px]">
                <div className="rounded-lg bg-[var(--color-canvas)] px-2.5 py-1.5">
                  <dt className="text-[10px] uppercase tracking-[0.05em] text-[var(--color-plum-400)]">GPS</dt>
                  <dd className="text-[var(--color-plum)]">{sel.gpsStatus} · ±{sel.accuracy ?? "?"} m</dd>
                </div>
                <div className="rounded-lg bg-[var(--color-canvas)] px-2.5 py-1.5">
                  <dt className="text-[10px] uppercase tracking-[0.05em] text-[var(--color-plum-400)]">Last fix</dt>
                  <dd className="text-[var(--color-plum)]">{relativeTime(sel.lastLocationAt, now)}</dd>
                </div>
                <div className="rounded-lg bg-[var(--color-canvas)] px-2.5 py-1.5">
                  <dt className="text-[10px] uppercase tracking-[0.05em] text-[var(--color-plum-400)]">Current case</dt>
                  <dd className="text-[var(--color-plum)]">
                    {sel.currentCaseId ? (
                      <Link href={`/emergencies/${sel.currentCaseId}`} className="underline underline-offset-2">
                        {sel.currentCaseNumber}
                      </Link>
                    ) : (
                      "None"
                    )}
                  </dd>
                </div>
                <div className="rounded-lg bg-[var(--color-canvas)] px-2.5 py-1.5">
                  <dt className="text-[10px] uppercase tracking-[0.05em] text-[var(--color-plum-400)]">Destination</dt>
                  <dd className="truncate text-[var(--color-plum)]">{sel.destination ?? "—"}</dd>
                </div>
              </dl>
              <p className="mt-2 text-[11px] font-semibold text-[var(--color-plum)]">Crew</p>
              <ul className="mt-1 space-y-0.5">
                {sel.crew.length === 0 ? (
                  <li className="text-[11px] text-[var(--color-plum-400)]">No crew assigned</li>
                ) : (
                  sel.crew.map((c) => (
                    <li key={c.name} className="text-[11.5px] text-[var(--color-plum-800)]">
                      {c.name} · {c.role} {c.phone ? `· ${c.phone}` : ""}
                    </li>
                  ))
                )}
              </ul>
              <p className="mt-2 text-[11px] font-semibold text-[var(--color-plum)]">Equipment</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {sel.equipment.length === 0 ? (
                  <span className="text-[11px] text-[var(--color-plum-400)]">None recorded</span>
                ) : (
                  sel.equipment.map((e) => (
                    <Badge key={e} fg="var(--color-plum-600)" bg="var(--color-tile)">{e.replace(/_/g, " ")}</Badge>
                  ))
                )}
              </div>
            </Card>
          ) : (
            <Card className="p-4">
              <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--color-plum-600)]">
                <MapPin className="size-3.5" /> Select a vehicle to inspect it
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-plum-400)]">
                Grey markers with a lost GPS signal are shown at their last known position and labelled stale.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
