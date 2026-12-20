"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Sparkline } from "./primitives";
import { cn } from "@/lib/utils";

type Tone = "rose" | "blue" | "emerald" | "sky";

const TONE: Record<Tone, { tile: string; glow: string }> = {
  rose: {
    tile: "border-rose-400/25 bg-rose-500/15 text-rose-300",
    glow: "bg-[radial-gradient(120%_130%_at_0%_0%,rgba(244,63,94,0.20),transparent_58%)]",
  },
  blue: {
    tile: "border-blue-400/25 bg-blue-500/15 text-blue-300",
    glow: "bg-[radial-gradient(120%_130%_at_0%_0%,rgba(59,130,246,0.22),transparent_58%)]",
  },
  emerald: {
    tile: "border-emerald-400/25 bg-emerald-500/15 text-emerald-300",
    glow: "bg-[radial-gradient(120%_130%_at_0%_0%,rgba(16,185,129,0.20),transparent_58%)]",
  },
  sky: {
    tile: "border-sky-400/25 bg-sky-500/15 text-sky-300",
    glow: "bg-[radial-gradient(120%_130%_at_0%_0%,rgba(14,165,233,0.20),transparent_58%)]",
  },
};

const DELTA_TONE = {
  rose: "text-rose-400",
  emerald: "text-emerald-400",
  blue: "text-blue-400",
} as const;

export function StatCard({
  label,
  icon,
  tone,
  value,
  valueSuffix,
  delta,
  pill,
  sub,
  trend,
  trendColor,
}: {
  label: string;
  icon: ReactNode;
  tone: Tone;
  value: string;
  valueSuffix?: string;
  delta?: { text: string; direction: "up" | "down"; tone: keyof typeof DELTA_TONE };
  pill?: { text: string };
  sub?: string;
  /** Sparkline values; omit when no real history exists for the metric. */
  trend?: number[];
  trendColor: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#1c3a63]/60 bg-[linear-gradient(180deg,rgba(14,34,64,0.85)_0%,rgba(9,23,46,0.94)_100%)] p-4 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.8)]">
      <div className={cn("pointer-events-none absolute inset-0", TONE[tone].glow)} aria-hidden="true" />
      <div className="relative flex items-start gap-3">
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl border [&_svg]:size-[22px]",
            TONE[tone].tile,
          )}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="whitespace-nowrap pt-0.5 text-[11.5px] font-medium leading-tight text-slate-400">{label}</p>
            {trend && trend.length >= 2 && (
              <Sparkline data={trend} color={trendColor} className="-mr-1 -mt-1.5 h-8 w-16 shrink-0" />
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-[27px] font-semibold leading-none tracking-[-0.02em] text-white tnum">
              {value}
            </span>
            {valueSuffix && (
              <span className="text-[15px] font-medium leading-none text-slate-400 tnum">{valueSuffix}</span>
            )}
            {delta && (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 text-[11.5px] font-semibold leading-none tnum",
                  DELTA_TONE[delta.tone],
                )}
              >
                {delta.direction === "up" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
                {delta.text}
              </span>
            )}
            {pill && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold leading-none text-emerald-400 tnum">
                {pill.text}
              </span>
            )}
          </div>
          {sub && <p className="mt-1.5 truncate text-[10.5px] leading-tight text-slate-500">{sub}</p>}
        </div>
      </div>
    </div>
  );
}
