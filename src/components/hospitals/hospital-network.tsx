"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, MapPin, Search } from "lucide-react";
import { Badge, Card, EmptyState, Input, StatusPill } from "@/components/ui";
import { EmergencyMap, type MapMarker } from "@/components/maps/emergency-map";
import { PROVENANCE_META, READINESS_META } from "@/lib/domain";
import { cn, relativeTime } from "@/lib/utils";
import type { HospitalSummary } from "@/lib/data/hospitals";

type ReadinessFilter = "all" | "ready" | "limited" | "unavailable" | "unknown" | "stale";
const TYPE_FILTERS = ["all", "municipal", "state_government", "private", "trust"] as const;

export function HospitalNetwork({ hospitals, nowIso }: { hospitals: HospitalSummary[]; nowIso: string }) {
  const [q, setQ] = useState("");
  const [readiness, setReadiness] = useState<ReadinessFilter>("all");
  const [type, setType] = useState<(typeof TYPE_FILTERS)[number]>("all");
  const [selected, setSelected] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      hospitals.filter((h) => {
        if (readiness !== "all" && h.readiness !== readiness) return false;
        if (type !== "all" && h.type !== type) return false;
        if (q.trim()) {
          const needle = q.toLowerCase();
          if (
            !h.name.toLowerCase().includes(needle) &&
            !(h.locality ?? "").toLowerCase().includes(needle) &&
            !(h.wardCode ?? "").toLowerCase().includes(needle)
          )
            return false;
        }
        return true;
      }),
    [hospitals, readiness, type, q],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { ready: 0, limited: 0, unavailable: 0, unknown: 0, stale: 0 };
    for (const h of hospitals) c[h.readiness] = (c[h.readiness] ?? 0) + 1;
    return c;
  }, [hospitals]);

  const markers: MapMarker[] = useMemo(
    () =>
      filtered
        .filter((h) => h.lat !== null && h.lon !== null)
        .map((h) => ({
          id: h.id,
          lat: h.lat as number,
          lon: h.lon as number,
          kind: "hospital" as const,
          label: h.shortName ?? h.name,
          color: (READINESS_META[h.readiness] ?? READINESS_META.unknown).fg,
          selected: selected === h.id,
          onClick: () => setSelected(h.id),
        })),
    [filtered, selected],
  );

  const selectedHospital = filtered.find((h) => h.id === selected) ?? null;

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
          Hospital network
        </p>
        <h1 className="text-h1 text-[var(--color-plum)]">Readiness intelligence</h1>
        <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
          {hospitals.length} hospitals. Readiness is assessed against each emergency&apos;s requirements, never as a
          single universal status. Capacity data here is simulated for this demonstration and is labelled as such.
        </p>
      </div>

      {/* Readiness summary */}
      <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {(["ready", "limited", "unavailable", "unknown", "stale"] as const).map((k) => {
          const meta = READINESS_META[k];
          return (
            <button
              key={k}
              onClick={() => setReadiness(readiness === k ? "all" : k)}
              className={cn(
                "rounded-[var(--radius-tile)] border p-3 text-left transition-colors",
                readiness === k ? "border-[var(--color-plum)] bg-[var(--color-lavender-soft)]" : "border-[var(--color-hairline)] bg-[var(--color-card-primary)] hover:bg-[var(--color-canvas)]",
              )}
            >
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em]" style={{ color: meta.fg }}>
                <span className="size-2 rounded-full" style={{ background: meta.fg }} />
                {meta.label}
              </p>
              <p className="mt-1 text-[24px] font-semibold tnum text-[var(--color-plum)]">{counts[k] ?? 0}</p>
              <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-[var(--color-plum-400)]">{meta.description}</p>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card>
          <div className="flex flex-wrap items-center gap-2 px-4 pt-4 pb-3">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-plum-400)]" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hospital, locality or ward" className="pl-9" />
            </div>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as typeof type)}
              className="rounded-full border border-[var(--color-hairline-strong)] bg-[var(--color-card-primary)] px-3 py-2 text-[12px] font-medium text-[var(--color-plum-600)]"
              aria-label="Filter by hospital type"
            >
              {TYPE_FILTERS.map((t) => (
                <option key={t} value={t}>{t === "all" ? "All types" : t.replace("_", " ")}</option>
              ))}
            </select>
            {(readiness !== "all" || type !== "all" || q) && (
              <button
                onClick={() => { setReadiness("all"); setType("all"); setQ(""); }}
                className="text-[11.5px] font-medium text-[var(--color-plum)] underline underline-offset-4"
              >
                Clear
              </button>
            )}
          </div>

          <div className="max-h-[560px] overflow-y-auto px-2 pb-3">
            {filtered.length === 0 ? (
              <EmptyState title="No hospitals match" description="Try clearing the filters." icon={<Building2 className="size-6" />} />
            ) : (
              <ul className="space-y-1">
                {filtered.map((h) => {
                  const meta = READINESS_META[h.readiness] ?? READINESS_META.unknown;
                  return (
                    <li key={h.id}>
                      <button
                        onClick={() => setSelected(h.id)}
                        className={cn(
                          "w-full rounded-[var(--radius-tile)] px-2.5 py-2 text-left transition-colors",
                          selected === h.id ? "bg-[var(--color-lavender-soft)]" : "hover:bg-[var(--color-canvas)]",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-semibold text-[var(--color-plum)]">{h.name}</p>
                            <p className="text-[11px] text-[var(--color-plum-600)]">
                              {h.locality ?? "Mumbai"} {h.wardCode ? `· Ward ${h.wardCode}` : ""} · {h.type.replace("_", " ")}
                            </p>
                          </div>
                          <StatusPill label={meta.label} fg={meta.fg} bg={meta.bg} />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--color-plum-400)]">
                          <span className="tnum">
                            ICU {h.icuAvailable === null ? "unknown" : `${h.icuAvailable}/${h.icuTotal ?? "?"}`}
                          </span>
                          <span>· reported {relativeTime(h.lastReportedAt, new Date(nowIso).getTime())}</span>
                          {h.incomingCount > 0 && <span>· {h.incomingCount} incoming</span>}
                          <Badge fg={PROVENANCE_META[h.receivingStatusProvenance]?.fg} bg={PROVENANCE_META[h.receivingStatusProvenance]?.bg}>
                            {PROVENANCE_META[h.receivingStatusProvenance]?.label ?? h.receivingStatusProvenance}
                          </Badge>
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
          {selectedHospital ? (
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[13.5px] font-semibold text-[var(--color-plum)]">{selectedHospital.name}</p>
                  <p className="mt-0.5 text-[11.5px] text-[var(--color-plum-600)]">
                    {selectedHospital.locality ?? "Mumbai"} · {selectedHospital.type.replace("_", " ")} ·{" "}
                    {selectedHospital.verification}
                  </p>
                </div>
                <StatusPill
                  label={(READINESS_META[selectedHospital.readiness] ?? READINESS_META.unknown).label}
                  fg={(READINESS_META[selectedHospital.readiness] ?? READINESS_META.unknown).fg}
                  bg={(READINESS_META[selectedHospital.readiness] ?? READINESS_META.unknown).bg}
                />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Stat label="Receiving" value={selectedHospital.receivingStatus.replace("_", " ")} />
                <Stat label="ICU" value={selectedHospital.icuAvailable === null ? "Unknown" : `${selectedHospital.icuAvailable} / ${selectedHospital.icuTotal ?? "?"}`} />
                <Stat label="Essential gaps" value={String(selectedHospital.essentialFailures)} />
                <Stat label="Unconfirmed" value={String(selectedHospital.essentialUnknown)} />
              </div>
              <Link
                href={`/hospitals/${selectedHospital.id}`}
                className="mt-3 inline-flex h-9 items-center rounded-full bg-[var(--color-plum)] px-4 text-[12.5px] font-semibold text-white"
              >
                Open hospital profile
              </Link>
            </Card>
          ) : (
            <Card className="p-4">
              <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--color-plum-600)]">
                <MapPin className="size-3.5" /> Select a hospital on the map or in the list
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-plum-400)]">
                Marker colour is the hospital&apos;s current readiness against the general template. Per-emergency
                readiness is computed when a case is matched.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-[var(--color-canvas)] px-2.5 py-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">{label}</p>
      <p className="text-[12.5px] font-medium capitalize text-[var(--color-plum)]">{value}</p>
    </div>
  );
}
