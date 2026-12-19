"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Info } from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Select } from "@/components/ui";
import { EMERGENCY_CATEGORIES, READINESS_META, categoryMeta } from "@/lib/domain";
import { formatMinutes } from "@/lib/utils";
import type { AnalyticsData } from "@/lib/data/analytics";

export function AnalyticsWorkspace({
  data,
  wards,
  hospitals,
}: {
  data: AnalyticsData;
  wards: Array<{ code: string; name: string }>;
  hospitals: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const f = data.filters;
  const [from, setFrom] = useState(f.from.slice(0, 10));
  const [to, setTo] = useState(f.to.slice(0, 10));
  const [category, setCategory] = useState(f.category);
  const [ward, setWard] = useState(f.ward);
  const [hospitalId, setHospitalId] = useState(f.hospitalId);
  const [status, setStatus] = useState(f.status);

  function apply() {
    const p = new URLSearchParams();
    p.set("from", new Date(`${from}T00:00:00`).toISOString());
    p.set("to", new Date(`${to}T23:59:59`).toISOString());
    if (category !== "all") p.set("category", category);
    if (ward !== "all") p.set("ward", ward);
    if (hospitalId !== "all") p.set("hospital", hospitalId);
    if (status !== "all") p.set("status", status);
    router.push(`/analytics?${p.toString()}`);
  }

  function exportReport() {
    const lines: string[] = [];
    lines.push("# Hospito — analytics export");
    lines.push(`# Reporting period: ${from} to ${to} (IST)`);
    lines.push(`# Filters: category=${category}, ward=${ward}, hospital=${hospitalId}, status=${status}`);
    lines.push("# Data provenance: hospital capacity is SIMULATED; case records are SIMULATED; geography is REAL (OpenStreetMap).");
    lines.push("");
    lines.push("metric,value");
    lines.push(`cases,${data.totals.cases}`);
    lines.push(`completed,${data.totals.completed}`);
    lines.push(`cancelled,${data.totals.cancelled}`);
    lines.push(`active,${data.totals.active}`);
    lines.push(`median_dispatch_to_assignment_min,${data.totals.medianDispatchMin ?? ""}`);
    lines.push(`median_scene_to_hospital_min,${data.totals.medianSceneToHospitalMin ?? ""}`);
    lines.push(`median_handoff_min,${data.totals.medianHandoffMin ?? ""}`);
    lines.push(`median_acknowledgement_min,${data.totals.acknowledgementMin ?? ""}`);
    lines.push(`hospital_rejections,${data.totals.rejectionCount}`);
    lines.push(`route_changes,${data.totals.routeChangeCount}`);
    lines.push(`matching_runs,${data.totals.matchingRunCount}`);
    lines.push(`matched_cases,${data.totals.matchedCaseCount}`);
    lines.push(`unmatched_cases,${data.totals.unmatchedCaseCount}`);
    lines.push(`cases_without_match_run,${data.totals.casesWithoutMatchRun}`);
    lines.push(`route_snapshots,${data.totals.routeSnapshotCount}`);
    lines.push(`route_snapshots_with_hazards,${data.totals.routeSnapshotHazardCount}`);
    lines.push("");
    lines.push("category,count");
    for (const r of data.byCategory) lines.push(`${r.category},${r.count}`);
    lines.push("");
    lines.push("ward,cases,hospitals");
    for (const r of data.wardCoverage) lines.push(`${r.ward},${r.cases},${r.hospitals}`);
    lines.push("");
    lines.push("# Metric definitions");
    for (const d of data.definitions) lines.push(`# ${d.metric}: ${d.definition}`);

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hospito-analytics-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
            Impact intelligence
          </p>
          <h1 className="text-h1 text-[var(--color-plum)]">Emergency analytics</h1>
          <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
            {data.totals.cases} cases in the selected period. Every chart reads the same filtered query, and each
            metric is defined below rather than implied.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={exportReport}>
          <Download className="size-3.5" /> Export report
        </Button>
      </div>

      <Card className="p-3">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="all">All categories</option>
            {EMERGENCY_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </Select>
          <Select value={ward} onChange={(e) => setWard(e.target.value)} aria-label="Ward">
            <option value="all">All wards</option>
            {wards.map((w) => <option key={w.code} value={w.code}>{w.code}</option>)}
          </Select>
          <Select value={hospitalId} onChange={(e) => setHospitalId(e.target.value)} aria-label="Hospital">
            <option value="all">All hospitals</option>
            {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
          </Select>
        </div>
        <div className="mt-2">
          <Button size="sm" onClick={apply}>Apply filters</Button>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Cases" value={String(data.totals.cases)} sub={`${data.totals.completed} completed · ${data.totals.cancelled} cancelled`} />
        <Metric label="Median dispatch → assignment" value={formatMinutes(data.totals.medianDispatchMin)} sub="case created to ambulance assigned" />
        <Metric label="Median scene → hospital" value={formatMinutes(data.totals.medianSceneToHospitalMin)} sub="patient onboard to arrival" />
        <Metric label="Median hospital acknowledgement" value={formatMinutes(data.totals.acknowledgementMin)} sub="pre-alert sent to acknowledged" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Cases per day</p>
          <p className="text-[11px] text-[var(--color-plum-400)]">Created in the selected period (IST)</p>
          <div className="mt-3 h-[180px]">
            {data.byDay.length === 0 ? (
              <EmptyState title="No cases in range" description="Widen the date range." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.byDay} margin={{ top: 4, right: 6, bottom: 0, left: -20 }}>
                  <defs>
                    <linearGradient id="dayFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#252B35" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#252B35" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(17,24,39,.08)" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 9, fill: "#64748B" }} axisLine={false} tickLine={false} tickFormatter={(v: string) => v.slice(5)} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, fontSize: 11, border: "1px solid rgba(17,24,39,.12)" }} />
                  <Area type="monotone" dataKey="count" stroke="#252B35" strokeWidth={2} fill="url(#dayFill)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Cases by hour of day</p>
          <p className="text-[11px] text-[var(--color-plum-400)]">All days in the period combined</p>
          <div className="mt-3 h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byHour} margin={{ top: 4, right: 6, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="rgba(17,24,39,.08)" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 9, fill: "#64748B" }} axisLine={false} tickLine={false} interval={3} />
                <YAxis tick={{ fontSize: 9, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 11, border: "1px solid rgba(17,24,39,.12)" }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} fill="#C65B5B" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">By category</p>
          <div className="mt-3 h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byCategory} layout="vertical" margin={{ top: 0, right: 10, bottom: 0, left: 6 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="category" width={92} tick={{ fontSize: 9, fill: "#64748B" }} axisLine={false} tickLine={false} tickFormatter={(v: string) => categoryMeta(v).label} />
                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 11, border: "1px solid rgba(17,24,39,.12)" }} />
                <Bar dataKey="count" radius={[0, 5, 5, 0]}>
                  {data.byCategory.map((c) => <Cell key={c.category} fill={categoryMeta(c.category).color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Current hospital readiness</p>
          <p className="text-[11px] text-[var(--color-plum-400)]">Network-wide, not filtered by case</p>
          <div className="mt-3 h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.readiness} dataKey="count" nameKey="level" innerRadius={38} outerRadius={66} paddingAngle={2} strokeWidth={0}>
                  {data.readiness.map((r) => <Cell key={r.level} fill={(READINESS_META[r.level] ?? READINESS_META.unknown).fg} />)}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 11, border: "1px solid rgba(17,24,39,.12)" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            {data.readiness.map((r) => (
              <span key={r.level} className="inline-flex items-center gap-1 text-[10.5px] text-[var(--color-plum-600)]">
                <span className="size-2 rounded-full" style={{ background: (READINESS_META[r.level] ?? READINESS_META.unknown).fg }} />
                {(READINESS_META[r.level] ?? READINESS_META.unknown).label} {r.count}
              </span>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Ward coverage" subtitle="Cases handled vs hospitals registered in each BMC ward" />
          <div className="max-h-[320px] overflow-y-auto px-4 pb-4">
            {data.wardCoverage.length === 0 ? (
              <EmptyState title="No ward data" description="No cases in the selected period." />
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[var(--color-hairline)]">
                    {["Ward", "Cases", "Hospitals", "Coverage"].map((h) => (
                      <th key={h} className="py-1.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.wardCoverage.map((w) => {
                    const ratio = w.hospitals === 0 ? 0 : w.cases / w.hospitals;
                    const weak = w.hospitals === 0 || ratio > 6;
                    return (
                      <tr key={w.ward} className="border-b border-[var(--color-hairline)] last:border-0">
                        <td className="py-1.5 text-[11.5px] font-medium text-[var(--color-plum)]">{w.ward}</td>
                        <td className="py-1.5 text-[11.5px] tnum text-[var(--color-plum-800)]">{w.cases}</td>
                        <td className="py-1.5 text-[11.5px] tnum text-[var(--color-plum-800)]">{w.hospitals}</td>
                        <td className="py-1.5">
                          <Badge fg={weak ? "#C65B5B" : "#43866A"} bg={weak ? "#FBECEC" : "#E6F1EC"}>
                            {w.hospitals === 0 ? "no hospital" : ratio > 6 ? "strained" : "covered"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Hospital rejections" subtitle="Why receiving hospitals declined patients" />
          <div className="px-4 pb-4">
            {data.rejections.length === 0 ? (
              <EmptyState title="No rejections recorded" description="No hospital declined a patient in this period." />
            ) : (
              <ul className="space-y-1.5">
                {data.rejections.map((r) => (
                  <li key={r.reason} className="flex items-start justify-between gap-2 rounded-lg bg-[var(--color-canvas)] px-2.5 py-1.5">
                    <span className="text-[11.5px] text-[var(--color-plum-800)]">{r.reason}</span>
                    <span className="shrink-0 text-[11.5px] font-semibold tnum text-[var(--color-plum)]">{r.count}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <MiniStat label="Route changes" value={String(data.totals.routeChangeCount)} />
              <MiniStat label="High-severity hazards" value={String(data.totals.hazardDelayCount)} />
              <MiniStat label="Rejections" value={String(data.totals.rejectionCount)} />
              <MiniStat label="Matching runs" value={String(data.totals.matchingRunCount)} />
              <MiniStat label="Route snapshots" value={String(data.totals.routeSnapshotCount)} />
              <MiniStat label="Snapshots with hazards" value={String(data.totals.routeSnapshotHazardCount)} />
            </div>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <p className="text-[13px] font-semibold text-[var(--color-plum)]">Matching outcomes</p>
        <p className="mt-1 text-[12px] text-[var(--color-plum-600)]">
          Latest run per case in the selected period. Cases without a run are included separately.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <MiniStat label="Recommended" value={String(data.totals.matchedCaseCount)} />
          <MiniStat label="No recommendation" value={String(data.totals.unmatchedCaseCount)} />
          <MiniStat label="No matching run" value={String(data.totals.casesWithoutMatchRun)} />
        </div>
      </Card>
      <Card className="p-4">
        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--color-plum)]">
          <Info className="size-3.5" /> Metric definitions &amp; data provenance
        </p>
        <ul className="mt-2 space-y-1">
          {data.definitions.map((d) => (
            <li key={d.metric} className="text-[11.5px] leading-relaxed text-[var(--color-plum-600)]">
              <span className="font-semibold text-[var(--color-plum-800)]">{d.metric}: </span>
              {d.definition}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge fg="#D69A45" bg="#FBF3E6">Capacity data: simulated</Badge>
          <Badge fg="#D69A45" bg="#FBF3E6">Case records: simulated</Badge>
          <Badge fg="#43866A" bg="#E6F1EC">Geography: real (OpenStreetMap)</Badge>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-[var(--color-plum-400)]">
          No claim is made that this system saved lives or reduced mortality. These are operational timing metrics
          measured on simulated records.
        </p>
      </Card>
    </div>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <Card className="p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">{label}</p>
      <p className="mt-1 text-[26px] font-semibold tnum text-[var(--color-plum)]">{value}</p>
      <p className="mt-0.5 text-[11px] text-[var(--color-plum-600)]">{sub}</p>
    </Card>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-[var(--color-canvas)] px-2.5 py-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">{label}</p>
      <p className="text-[14px] font-semibold tnum text-[var(--color-plum)]">{value}</p>
    </div>
  );
}
