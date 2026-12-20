"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Ambulance,
  Building2,
  Clock,
  MapPin,
  Maximize2,
  TriangleAlert,
  X,
} from "lucide-react";
import type { DashboardData } from "@/lib/public-dashboard";
import { DashboardShell } from "@/components/public/public-shell";
import { StatCard } from "./stat-card";
import { NetworkMap, type MapSelection } from "./network-map";
import { EmergencyAnalyticsPanel, HospitalTypesPanel } from "./charts";
import { AllHospitalsModal, HospitalDetailModal, HospitalNetworkPanel } from "./hospital-panels";
import { ActivityModal, RecentActivityPanel } from "./activity-panel";
import { FullMapOverlay } from "./overlays";
import { SelectionDetails } from "./selection-details";
import { Panel, PanelHeader, SimulatedBadge } from "./primitives";

type Overlay =
  | { kind: "map" }
  | { kind: "hospitals" }
  | { kind: "activity" }
  | { kind: "hospital"; id: string; backTo?: "hospitals" | "map" }
  | null;

export function PublicDashboard({ data }: { data: DashboardData }) {
  const [selection, setSelection] = useState<MapSelection>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const nowMs = useMemo(() => new Date(data.generatedAt).getTime(), [data.generatedAt]);

  const { stats } = data;
  const has = data.available;
  const hasAnalytics = data.analytics["24h"].length > 0;
  const emergenciesDelta = stats.emergencies.delta;
  const responseDelta = stats.responseTime.deltaPct;

  const scrollTo = (target: "top" | "activity" | "analytics") => {
    if (target === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <DashboardShell
      data={data}
      onOpenMap={() => setOverlay({ kind: "map" })}
      onOpenHospitals={() => setOverlay({ kind: "hospitals" })}
      onScrollTo={scrollTo}
    >
      <main id="top" className="mx-auto max-w-[1560px] space-y-4 px-4 py-5 lg:px-6">
        <h1 className="sr-only">Golden Hour — Mumbai Emergency Network public dashboard</h1>

        {!has && (
          <div
            role="status"
            className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-[12px] leading-relaxed text-rose-200"
          >
            The network snapshot is unavailable right now, so this dashboard is showing an empty
            state. Figures return on the next successful load.
          </div>
        )}

        {/* Top statistics */}
        <section aria-label="Network statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Active Emergencies"
            icon={<TriangleAlert />}
            tone="rose"
            value={has ? String(stats.emergencies.value) : "—"}
            delta={
              has && emergenciesDelta !== null && emergenciesDelta !== 0
                ? {
                    text: `${emergenciesDelta > 0 ? "+" : ""}${emergenciesDelta}`,
                    direction: emergenciesDelta > 0 ? "up" : "down",
                    tone: "rose",
                  }
                : undefined
            }
            sub={
              has
                ? hasAnalytics
                  ? "new cases last 24h vs prior 24h"
                  : "active cases · case records"
                : "Snapshot unavailable"
            }
            trend={stats.emergencies.trend}
            trendColor="#f43f5e"
          />
          <StatCard
            label="Ambulances Active"
            icon={<Ambulance />}
            tone="blue"
            value={has ? String(stats.ambulances.total) : "—"}
            sub={
              has
                ? `${stats.ambulances.available} available · ${stats.ambulances.responding} responding`
                : "Snapshot unavailable"
            }
            trend={stats.ambulances.trend}
            trendColor="#3b82f6"
          />
          <StatCard
            label="Hospitals Available"
            icon={<Building2 />}
            tone="emerald"
            value={has ? String(stats.hospitals.ready) : "—"}
            valueSuffix={has ? `/ ${stats.hospitals.total}` : undefined}
            pill={has ? { text: `${stats.hospitals.pct}%` } : undefined}
            sub={
              has
                ? `${stats.hospitals.total} in network · ${stats.hospitals.ready} ready to receive`
                : "Snapshot unavailable"
            }
            trend={stats.hospitals.trend}
            trendColor="#22c55e"
          />
          <StatCard
            label="Avg Response Time"
            icon={<Clock />}
            tone="sky"
            value={
              has && stats.responseTime.minutes !== null
                ? stats.responseTime.minutes.toFixed(1)
                : "—"
            }
            valueSuffix={has && stats.responseTime.minutes !== null ? "min" : undefined}
            delta={
              has && responseDelta !== null && responseDelta !== 0
                ? {
                    text: `${Math.abs(responseDelta)}%`,
                    direction: responseDelta < 0 ? "down" : "up",
                    tone: responseDelta < 0 ? "emerald" : "rose",
                  }
                : undefined
            }
            sub={
              has
                ? stats.responseTime.minutes !== null
                  ? "median call → on-scene · 30 days"
                  : "no on-scene timestamps yet"
                : "Snapshot unavailable"
            }
            trend={stats.responseTime.trend}
            trendColor="#38bdf8"
          />
        </section>

        {/* Map + Hospital network */}
        <section className="grid gap-4 xl:grid-cols-12">
          <Panel className="overflow-hidden xl:col-span-8">
            <PanelHeader
              icon={<MapPin className="size-4" />}
              title="Mumbai Emergency Network Map"
              subtitle="Interactive 3D view · hospitals, ambulances & active emergencies"
              action={
                <>
                  <SimulatedBadge className="hidden sm:inline-flex" />
                  <button
                    type="button"
                    onClick={() => setOverlay({ kind: "map" })}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-[11.5px] font-semibold text-white transition-colors hover:bg-blue-500"
                  >
                    <Maximize2 className="size-3.5" /> View Full Map
                  </button>
                </>
              }
            />
            <div className="relative border-t border-white/[0.05]">
              <NetworkMap
                hospitals={data.hospitals}
                ambulances={data.ambulances}
                emergencies={data.emergencies}
                selection={selection}
                onSelect={setSelection}
                className="h-[320px] w-full sm:h-[390px] xl:h-[430px]"
              />
              {selection && (
                <div className="absolute right-3 top-3 z-10 w-[246px] max-w-[calc(100%-24px)] rounded-xl border border-white/10 bg-[#06142b]/95 p-3.5 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.9)] backdrop-blur">
                  <button
                    type="button"
                    onClick={() => setSelection(null)}
                    aria-label="Close marker details"
                    className="absolute right-2 top-2 grid size-6 place-items-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <X className="size-3.5" />
                  </button>
                  <div className="pr-5">
                    <SelectionDetails
                      data={data}
                      selection={selection}
                      nowMs={nowMs}
                      onOpenHospital={(id) => setOverlay({ kind: "hospital", id })}
                    />
                  </div>
                </div>
              )}
            </div>
          </Panel>

          <div className="xl:col-span-4">
            <HospitalNetworkPanel
              hospitals={data.hospitals}
              featuredIds={data.featuredIds}
              nowMs={nowMs}
              onSelect={(id) => setOverlay({ kind: "hospital", id })}
              onViewAll={() => setOverlay({ kind: "hospitals" })}
            />
          </div>
        </section>

        {/* Donut + Analytics + Activity */}
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-[324px_minmax(0,1fr)_minmax(0,380px)]">
          <div className="min-w-0">
            <HospitalTypesPanel distribution={data.distribution} total={data.hospitals.length} />
          </div>
          <div className="min-w-0">
            <EmergencyAnalyticsPanel analytics={data.analytics} />
          </div>
          <div className="min-w-0 md:col-span-2 xl:col-span-1">
            <RecentActivityPanel events={data.activity} onViewAll={() => setOverlay({ kind: "activity" })} />
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-2 px-1 pb-3 pt-1 text-[10.5px] text-slate-500">
          <p className="flex items-center gap-1.5">
            <MapPin className="size-3.5" />
            Map data © OpenStreetMap contributors · OpenFreeMap · In an emergency, call 108
          </p>
          <p className="flex flex-wrap items-center gap-1.5">
            Demonstration dashboard — capacity, fleet and map positions are simulated; analytics
            are computed from case records ·
            <Link
              href="/privacy"
              className="font-medium text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
            >
              Privacy notice
            </Link>
          </p>
        </footer>
      </main>

      {overlay?.kind === "map" && (
        <FullMapOverlay
          data={data}
          nowMs={nowMs}
          selection={selection}
          onSelect={setSelection}
          onClose={() => setOverlay(null)}
          onOpenHospital={(id) => setOverlay({ kind: "hospital", id, backTo: "map" })}
        />
      )}

      {overlay?.kind === "hospitals" && (
        <AllHospitalsModal
          hospitals={data.hospitals}
          nowMs={nowMs}
          onClose={() => setOverlay(null)}
          onSelect={(id) => setOverlay({ kind: "hospital", id, backTo: "hospitals" })}
        />
      )}

      {overlay?.kind === "activity" && (
        <ActivityModal events={data.activity} onClose={() => setOverlay(null)} />
      )}

      {overlay?.kind === "hospital" &&
        (() => {
          const hospital = data.hospitals.find((h) => h.id === overlay.id);
          if (!hospital) return null;
          const backTo = overlay.backTo;
          return (
            <HospitalDetailModal
              hospital={hospital}
              nowMs={nowMs}
              onClose={() => setOverlay(null)}
              onBack={
                backTo
                  ? () => setOverlay(backTo === "map" ? { kind: "map" } : { kind: "hospitals" })
                  : undefined
              }
              backLabel={backTo === "map" ? "Back to map" : "All hospitals"}
              onViewOnMap={() => {
                setSelection({ kind: "hospital", id: hospital.id });
                setOverlay({ kind: "map" });
              }}
            />
          );
        })()}

      <style jsx global>{`
        .gh-scroll::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .gh-scroll::-webkit-scrollbar-thumb {
          background: rgba(148, 163, 184, 0.28);
          border-radius: 999px;
        }
        .gh-scroll::-webkit-scrollbar-track {
          background: transparent;
        }
        .gh-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(148, 163, 184, 0.28) transparent;
        }
      `}</style>
    </DashboardShell>
  );
}
