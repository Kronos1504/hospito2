"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowRight, CircleDot, Clock, MapPin, Siren,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Badge, Card, CardHeader, EmptyState, SectionHeading } from "@/components/ui";
import { EmergencyMap, type MapMarker, type MapRoute } from "@/components/maps/emergency-map";
import {
  AMBULANCE_STATUS_META, CASE_STATUS_LABEL, READINESS_META, categoryMeta, type CaseStatus,
} from "@/lib/domain";
import { clockTime, cn, relativeTime } from "@/lib/utils";
import type { DashboardData } from "@/lib/data/dashboard";

const CATEGORY_FILTERS = ["all", "cardiac", "stroke", "trauma", "road_accident", "obstetric", "general_critical"] as const;

export function CommandCenter({
  data,
  trafficAware = false,
  cityName = "Mumbai",
}: {
  data: DashboardData;
  trafficAware?: boolean;
  cityName?: string;
}) {
  const [categoryFilter, setCategoryFilter] = useState<(typeof CATEGORY_FILTERS)[number]>("all");
  const [selectedCase, setSelectedCase] = useState<string | null>(null);
  const [layer, setLayer] = useState<"all" | "hospitals" | "ambulances">("all");

  const filteredCases = useMemo(
    () => data.activeCases.filter((c) => categoryFilter === "all" || c.category === categoryFilter),
    [data.activeCases, categoryFilter],
  );

  const markers: MapMarker[] = useMemo(() => {
    const out: MapMarker[] = [];
    if (layer !== "ambulances") {
      for (const h of data.hospitals) {
        if (!h.lat || !h.lon) continue;
        const meta = READINESS_META[h.readiness] ?? READINESS_META.unknown;
        out.push({
          id: `h-${h.id}`,
          lat: h.lat,
          lon: h.lon,
          kind: "hospital",
          label: h.shortName ?? h.name,
          color: meta.fg,
          dimmed: selectedCase ? false : false,
        });
      }
    }
    if (layer !== "hospitals") {
      for (const a of data.ambulances) {
        if (a.lat === null || a.lon === null) continue;
        const meta = AMBULANCE_STATUS_META[a.status] ?? AMBULANCE_STATUS_META.available;
        out.push({
          id: `a-${a.id}`,
          lat: a.lat,
          lon: a.lon,
          kind: "ambulance",
          label: a.callSign,
          color: meta.fg,
        });
      }
    }
    for (const c of filteredCases) {
      if (c.lat === null || c.lon === null) continue;
      out.push({
        id: `c-${c.id}`,
        lat: c.lat,
        lon: c.lon,
        kind: "incident",
        label: c.caseNumber,
        color: categoryMeta(c.category).color,
        selected: selectedCase === c.id,
      });
    }
    return out;
  }, [data.hospitals, data.ambulances, filteredCases, layer, selectedCase]);

  const routes: MapRoute[] = useMemo(() => [], []);

  const activeSelected = data.activeCases.find((c) => c.id === selectedCase) ?? null;
  const nowMs = new Date(data.generatedAt).getTime();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
            Emergency command center
          </p>
          <h1 className="text-h1 text-[var(--color-plum)]">{cityName}, right now</h1>
          <p className="mt-1.5 max-w-2xl text-[14px] text-[var(--color-plum-600)]">
            {data.activeCases.length} active emergencies · {data.hospitals.length} hospitals in the network ·{" "}
            {data.ambulances.length} registered ambulances
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/case-tracking"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--color-hairline-strong)] bg-[var(--color-card-primary)] px-4 text-[13px] font-medium text-[var(--color-plum)] hover:bg-[var(--color-lavender-soft)]"
          >
            All cases <ArrowRight className="size-3.5" />
          </Link>
          <Link
            href="/emergencies/new"
            className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--color-orange)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--color-orange-tint)]"
          >
            <Siren className="size-4" /> New emergency
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {data.kpis.map((k) => (
          <Link key={k.key} href={k.href} className="group">
            <Card className="h-full p-4 transition-shadow group-hover:shadow-[var(--shadow-raised)]">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">
                {k.label}
              </p>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-metric text-[var(--color-plum)]">
                  {k.value === null ? "—" : k.value}
                </span>
                {k.unit ? <span className="text-[13px] font-medium text-[var(--color-plum-400)]">{k.unit}</span> : null}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[11px] text-[var(--color-plum-400)]">{k.window}</span>
                {k.comparison?.delta !== undefined && k.comparison?.delta !== null ? (
                  <Badge
                    fg={k.comparison.delta > 0 ? "#C65B5B" : "#43866A"}
                    bg={k.comparison.delta > 0 ? "#FBECEC" : "#E6F1EC"}
                  >
                    {k.comparison.delta > 0 ? "+" : ""}
                    {k.comparison.delta} vs prev 24 h
                  </Badge>
                ) : null}
              </div>
              <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-[var(--color-plum-400)]">{k.hint}</p>
            </Card>
          </Link>
        ))}
      </div>

      {/* Map + alerts */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3">
            <div className="flex items-center gap-2">
              <MapPin className="size-4 text-[var(--color-plum-400)]" />
              <h3 className="text-[15px] font-semibold text-[var(--color-plum)]">Live operations map</h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex rounded-full border border-[var(--color-hairline-strong)] p-0.5">
                {(["all", "hospitals", "ambulances"] as const).map((l) => (
                  <button
                    key={l}
                    onClick={() => setLayer(l)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[11.5px] font-medium capitalize",
                      layer === l ? "bg-[var(--color-plum)] text-white" : "text-[var(--color-plum-600)]",
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
                className="rounded-full border border-[var(--color-hairline-strong)] bg-[var(--color-card-primary)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--color-plum-600)]"
                aria-label="Filter incidents by category"
              >
                {CATEGORY_FILTERS.map((c) => (
                  <option key={c} value={c}>
                    {c === "all" ? "All categories" : categoryMeta(c).label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <EmergencyMap
            markers={markers}
            routes={routes}
            className="h-[420px] w-full rounded-none border-0 border-t border-[var(--color-hairline)]"
            onMapClick={() => undefined}
          />
          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--color-hairline)] px-4 py-2.5">
            <LegendItem color="var(--color-ready)" label="Ready" />
            <LegendItem color="var(--color-limited)" label="Limited" />
            <LegendItem color="var(--color-unavailable)" label="Unavailable" />
            <LegendItem color="var(--color-unknown)" label="Unknown / stale" />
            <span className="mx-1 h-3 w-px bg-[var(--color-hairline-strong)]" />
            <LegendItem color="var(--color-cat-cardiac)" label="Incident" shape="ring" />
            <LegendItem color="var(--color-plum-400)" label="Ambulance" shape="dot" />
            <span className="ml-auto text-[10.5px] text-[var(--color-plum-400)]">
              Basemap © OpenStreetMap contributors · capacity data simulated
            </span>
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            title="Critical alerts"
            subtitle={`${data.alerts.length} items needing attention`}
            action={<AlertTriangle className="size-4 text-[var(--color-orange)]" />}
          />
          <div className="max-h-[520px] flex-1 overflow-y-auto px-2 pb-3">
            {data.alerts.length === 0 ? (
              <EmptyState
                title="No critical alerts"
                description="Every active case has a confirmed destination and fresh readiness data."
                icon={<CircleDot className="size-6" />}
              />
            ) : (
              <ul className="space-y-1">
                {data.alerts.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={a.href}
                      className="flex items-start gap-2.5 rounded-xl px-2.5 py-2.5 hover:bg-[var(--color-lavender-soft)]"
                    >
                      <span
                        className="mt-1 size-2 shrink-0 rounded-full"
                        style={{
                          background:
                            a.severity === "critical" ? "var(--color-unavailable)" : "var(--color-limited)",
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[12.5px] font-semibold leading-snug text-[var(--color-plum)]">
                          {a.title}
                        </span>
                        <span className="mt-0.5 block text-[11.5px] leading-snug text-[var(--color-plum-600)]">
                          {a.detail}
                        </span>
                        <span className="mt-1 block text-[10.5px] text-[var(--color-plum-400)]">
                          {relativeTime(a.at, nowMs)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {/* Active cases + activity */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Active emergencies"
            subtitle="Newest first · click a row to locate it on the map"
            action={
              <Link href="/case-tracking" className="text-[12px] font-semibold text-[var(--color-plum)] underline underline-offset-4">
                View all
              </Link>
            }
          />
          <div className="overflow-x-auto">
            {filteredCases.length === 0 ? (
              <EmptyState
                title="No active emergencies"
                description="Nothing is currently in flight. New cases appear here the moment they are created."
                icon={<Siren className="size-6" />}
              />
            ) : (
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-y border-[var(--color-hairline)] bg-[var(--color-canvas)]">
                    {["Case", "Category", "Status", "Destination", "Ambulance", "ETA"].map((h) => (
                      <th
                        key={h}
                        className="px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-400)]"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredCases.slice(0, 12).map((c) => {
                    const cat = categoryMeta(c.category);
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCase(c.id)}
                        className={cn(
                          "cursor-pointer border-b border-[var(--color-hairline)] last:border-0 hover:bg-[var(--color-lavender-soft)]",
                          selectedCase === c.id && "bg-[var(--color-lavender-soft)]",
                        )}
                      >
                        <td className="px-3 py-2.5">
                          <Link href={`/emergencies/${c.id}`} className="font-mono text-[12px] font-semibold text-[var(--color-plum)] hover:underline">
                            {c.caseNumber}
                          </Link>
                          <p className="text-[10.5px] text-[var(--color-plum-400)]">
                            {c.wardCode ? `Ward ${c.wardCode}` : c.locality ?? "Mumbai"} · {clockTime(c.createdAt)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--color-plum-800)]">
                            <span className="size-2 rounded-full" style={{ background: cat.color }} />
                            {cat.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="text-[12px] text-[var(--color-plum-800)]">
                            {CASE_STATUS_LABEL[c.status as CaseStatus] ?? c.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-[12px] text-[var(--color-plum-800)]">
                          {c.hospitalName ?? <span className="text-[var(--color-plum-400)]">Not selected</span>}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11.5px] text-[var(--color-plum-800)]">
                          {c.ambulanceCallSign ?? <span className="text-[var(--color-plum-400)]">—</span>}
                        </td>
                        <td className="px-3 py-2.5 text-[12px] tnum text-[var(--color-plum-800)]">
                          {c.etaAt ? clockTime(c.etaAt) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          {activeSelected && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-hairline)] px-4 py-2.5">
              <Badge fg="var(--color-plum)" bg="var(--color-lavender-soft)">{activeSelected.caseNumber}</Badge>
              <span className="text-[12px] text-[var(--color-plum-600)]">
                {categoryMeta(activeSelected.category).label} · {CASE_STATUS_LABEL[activeSelected.status as CaseStatus]}
              </span>
              <Link
                href={`/emergencies/${activeSelected.id}`}
                className="ml-auto text-[12px] font-semibold text-[var(--color-plum)] underline underline-offset-4"
              >
                Open case
              </Link>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Activity" subtitle="Every action, timestamped and attributed" action={<Clock className="size-4 text-[var(--color-plum-400)]" />} />
          <div className="max-h-[420px] overflow-y-auto px-3 pb-3">
            {data.activity.length === 0 ? (
              <EmptyState title="No activity yet" description="Case events will appear here as they happen." />
            ) : (
              <ol className="relative space-y-0.5 border-l border-[var(--color-hairline)] pl-4">
                {data.activity.map((e) => (
                  <li key={e.id} className="relative py-1.5">
                    <span className="absolute -left-[21px] top-3 size-2 rounded-full border-2 border-white bg-[var(--color-plum-400)]" />
                    <p className="text-[12px] font-medium leading-snug text-[var(--color-plum)]">
                      {eventLabel(e.eventType, e.toStatus)}
                    </p>
                    <p className="text-[11px] text-[var(--color-plum-600)]">
                      <Link href={`/emergencies/${e.caseId}`} className="font-mono hover:underline">
                        {e.caseNumber}
                      </Link>
                      {e.actorLabel ? ` · ${e.actorLabel}` : ""}
                    </p>
                    <p className="text-[10.5px] text-[var(--color-plum-400)]">{clockTime(e.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Card>
      </div>

      {/* Charts */}
      <div>
        <SectionHeading
          eyebrow="Operational picture"
          title="Where the pressure is"
          description="All charts read from the same case records as the tables above."
        />
        <div className="mt-4 grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">
          <Card className="p-4">
            <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Emergencies · last 24 hours</p>
            <p className="text-[11px] text-[var(--color-plum-400)]">Cases created per hour (IST)</p>
            <div className="mt-3 h-[150px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.charts.byHour} margin={{ top: 4, right: 4, bottom: 0, left: -22 }}>
                  <defs>
                    <linearGradient id="hourFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#C65B5B" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#C65B5B" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="hour" tick={{ fontSize: 9, fill: "#64748B" }} interval={5} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, fontSize: 11, border: "1px solid rgba(17,24,39,.12)" }} />
                  <Area type="monotone" dataKey="count" stroke="#C65B5B" strokeWidth={2} fill="url(#hourFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-4">
            <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">By category</p>
            <p className="text-[11px] text-[var(--color-plum-400)]">Last 24 hours</p>
            <div className="mt-3 h-[150px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.byCategory} margin={{ top: 4, right: 4, bottom: 0, left: -22 }}>
                  <XAxis dataKey="category" tick={{ fontSize: 8, fill: "#64748B" }} axisLine={false} tickLine={false}
                    tickFormatter={(v: string) => categoryMeta(v).label.split(" ")[0]} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, fontSize: 11, border: "1px solid rgba(17,24,39,.12)" }}
                    formatter={(v, _n, p) => [Number(v), categoryMeta((p as { payload?: { category?: string } }).payload?.category ?? "").label]} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {data.charts.byCategory.map((c) => (
                      <Cell key={c.category} fill={categoryMeta(c.category).color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-4">
            <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Hospital readiness</p>
            <p className="text-[11px] text-[var(--color-plum-400)]">All network hospitals</p>
            <div className="mt-3 h-[150px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.charts.readiness}
                    dataKey="count"
                    nameKey="level"
                    innerRadius={34}
                    outerRadius={58}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {data.charts.readiness.map((r) => (
                      <Cell key={r.level} fill={(READINESS_META[r.level] ?? READINESS_META.unknown).fg} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 12, fontSize: 11, border: "1px solid rgba(17,24,39,.12)" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {data.charts.readiness.map((r) => (
                <span key={r.level} className="inline-flex items-center gap-1 text-[10.5px] text-[var(--color-plum-600)]">
                  <span className="size-2 rounded-full" style={{ background: (READINESS_META[r.level] ?? READINESS_META.unknown).fg }} />
                  {(READINESS_META[r.level] ?? READINESS_META.unknown).label} {r.count}
                </span>
              ))}
            </div>
          </Card>

          <Card className="p-4">
            <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Fleet status</p>
            <p className="text-[11px] text-[var(--color-plum-400)]">Registered ambulances</p>
            <div className="mt-3 h-[150px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.fleet} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 4 }}>
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="status"
                    width={92}
                    tick={{ fontSize: 9, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: string) => (AMBULANCE_STATUS_META[v] ?? { label: v }).label}
                  />
                  <Tooltip contentStyle={{ borderRadius: 12, fontSize: 11, border: "1px solid rgba(17,24,39,.12)" }}
                    formatter={(v, _n, p) => [Number(v), (AMBULANCE_STATUS_META[(p as { payload?: { status?: string } }).payload?.status ?? ""] ?? { label: "" }).label]} />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} fill="#252B35" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>

      <p className="pb-2 text-[11px] text-[var(--color-plum-400)]">
        Generated {clockTime(data.generatedAt)} IST · hospital capacity is simulated for this demonstration ·
        {trafficAware ? " routing is live traffic-aware via TomTom/Mapbox" : " routing is road-network based and not traffic-aware"}
      </p>
    </div>
  );
}

function LegendItem({ color, label, shape = "square" }: { color: string; label: string; shape?: "square" | "ring" | "dot" }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[10.5px] text-[var(--color-plum-600)]">
      <span
        className="inline-block size-2.5"
        style={{
          background: shape === "ring" ? "transparent" : color,
          border: shape === "ring" ? `2px solid ${color}` : undefined,
          borderRadius: shape === "square" ? 3 : 999,
        }}
      />
      {label}
    </span>
  );
}

function eventLabel(eventType: string, toStatus: string | null) {
  const map: Record<string, string> = {
    case_created: "Emergency received",
    status_change: toStatus ? `Status → ${CASE_STATUS_LABEL[toStatus as CaseStatus] ?? toStatus}` : "Status changed",
    destination_approved: "Hospital selected",
    hospital_confirmed: "Hospital confirmed",
    hospital_rejected: "Hospital declined",
    ambulance_assigned: "Ambulance assigned",
    assignment_accepted: "Crew accepted assignment",
    assignment_declined: "Crew declined assignment",
    pre_alert_sent: "Pre-alert sent",
    eta_updated: "ETA updated",
  };
  return map[eventType] ?? eventType.replace(/_/g, " ");
}
