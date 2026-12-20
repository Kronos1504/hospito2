"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardData, HospitalDistributionSlice, PeriodKey } from "@/lib/public-dashboard";
import { EmptyNote, Panel } from "./primitives";
import { cn } from "@/lib/utils";

const TOOLTIP_STYLE = {
  background: "#081a33",
  border: "1px solid rgba(96,165,250,0.28)",
  borderRadius: 12,
  fontSize: 12,
  color: "#e2e8f0",
  boxShadow: "0 16px 40px -16px rgba(0,0,0,0.8)",
} as const;

export function HospitalTypesPanel({
  distribution,
  total,
}: {
  distribution: HospitalDistributionSlice[];
  total: number;
}) {
  const hasData = total > 0 && distribution.some((d) => d.count > 0);
  return (
    <Panel className="flex h-full flex-col p-4 sm:p-5">
      <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-slate-100">Hospital Types</h2>
      <p className="mt-0.5 text-[11px] text-slate-400">Distribution by care category</p>
      {hasData ? (
        <div className="mt-3 flex flex-1 flex-wrap items-center gap-x-3 gap-y-3">
          <div className="relative mx-auto h-[124px] w-[124px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distribution}
                  dataKey="count"
                  nameKey="label"
                  innerRadius={39}
                  outerRadius={56}
                  paddingAngle={2.5}
                  cornerRadius={4}
                  startAngle={90}
                  endAngle={-270}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {distribution.map((d) => (
                    <Cell key={d.key} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: "#e2e8f0" }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[23px] font-semibold leading-none tracking-[-0.02em] text-white tnum">
                {total}
              </span>
              <span className="mt-1 text-[10px] text-slate-400">Total</span>
            </div>
          </div>
          <ul className="min-w-[132px] flex-1 space-y-2">
            {distribution.map((d) => (
              <li key={d.key} className="flex items-center gap-2 text-[11.5px]">
                <span className="size-2 shrink-0 rounded-full" style={{ background: d.color }} />
                <span className="min-w-0 flex-1 truncate text-slate-300">{d.label}</span>
                <span className="font-semibold text-slate-100 tnum">{d.pct}%</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mt-4 flex-1">
          <EmptyNote>Hospital distribution is unavailable right now.</EmptyNote>
        </div>
      )}
    </Panel>
  );
}

const PERIODS: Array<{ key: PeriodKey; label: string; short: string }> = [
  { key: "24h", label: "Last 24 hours", short: "24h" },
  { key: "7d", label: "Last 7 days", short: "7d" },
  { key: "30d", label: "Last 30 days", short: "30d" },
];

export function EmergencyAnalyticsPanel({ analytics }: { analytics: DashboardData["analytics"] }) {
  const [period, setPeriod] = useState<PeriodKey>("24h");
  const series = analytics[period] ?? [];
  const hasData = series.length > 0;

  return (
    <Panel id="analytics" className="flex h-full scroll-mt-24 flex-col p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-slate-100">Emergency Analytics</h2>
          <p className="mt-0.5 text-[11px] text-slate-400">Incoming vs resolved emergencies · from case records</p>
        </div>
        <div
          role="group"
          aria-label="Analytics period"
          className="inline-flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5"
        >
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              aria-pressed={period === p.key}
              title={p.label}
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors",
                period === p.key
                  ? "bg-blue-600 text-white shadow-[0_4px_12px_-4px_rgba(37,99,235,0.8)]"
                  : "text-slate-400 hover:text-slate-100",
              )}
            >
              {p.short}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[#3b82f6]" /> Incoming
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[#22c55e]" /> Resolved
        </span>
        <span className="ml-auto hidden text-[10.5px] text-slate-500 sm:inline">{PERIODS.find((p) => p.key === period)?.label}</span>
      </div>

      {hasData ? (
        <div className="mt-2 h-[196px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 8, right: 6, left: -14, bottom: 0 }}>
              <defs>
                <linearGradient id="gh-incoming" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.32} />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gh-resolved" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22c55e" stopOpacity={0.26} />
                  <stop offset="100%" stopColor="#22c55e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.10)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "#7b93b8", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={16}
              />
              <YAxis
                tick={{ fill: "#7b93b8", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={38}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: "#94a3b8", marginBottom: 2 }}
                itemStyle={{ color: "#e2e8f0" }}
                cursor={{ stroke: "rgba(96,165,250,0.35)", strokeWidth: 1 }}
              />
              <Area
                type="monotone"
                dataKey="incoming"
                name="Incoming"
                isAnimationActive={false}
                stroke="#3b82f6"
                strokeWidth={2.4}
                fill="url(#gh-incoming)"
                activeDot={{ r: 4, fill: "#60a5fa", stroke: "#081a33", strokeWidth: 2 }}
              />
              <Area
                type="monotone"
                dataKey="resolved"
                name="Resolved"
                isAnimationActive={false}
                stroke="#22c55e"
                strokeWidth={2.2}
                fill="url(#gh-resolved)"
                activeDot={{ r: 4, fill: "#4ade80", stroke: "#081a33", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 flex-1">
          <EmptyNote>Analytics are unavailable right now.</EmptyNote>
        </div>
      )}
    </Panel>
  );
}
