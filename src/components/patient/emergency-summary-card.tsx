"use client";

import type { ReactNode } from "react";
import { Activity, AlertTriangle, HeartPulse, Wind } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  BASIS_LABEL,
  CATEGORY_LABEL,
  RED_FLAG_LABEL,
  URGENCY_LABEL,
  localized,
  triStateLabel,
  type Lang,
} from "@/lib/patient/assistant";
import type { IntakeSummary, UrgencyLevel } from "@/lib/patient/types";

export const URGENCY_TONE: Record<UrgencyLevel, { fg: string; bg: string; border: string }> = {
  critical: { fg: "#fda4af", bg: "rgba(244,63,94,0.16)", border: "rgba(244,63,94,0.4)" },
  high: { fg: "#fcd34d", bg: "rgba(245,158,11,0.16)", border: "rgba(245,158,11,0.4)" },
  moderate: { fg: "#7dd3fc", bg: "rgba(56,189,248,0.16)", border: "rgba(56,189,248,0.4)" },
  low: { fg: "#86efac", bg: "rgba(34,197,94,0.16)", border: "rgba(34,197,94,0.38)" },
};

export function UrgencyPill({ urgency, lang = "en", className }: { urgency: UrgencyLevel; lang?: Lang; className?: string }) {
  const tone = URGENCY_TONE[urgency];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em]",
        className,
      )}
      style={{ color: tone.fg, background: tone.bg, borderColor: tone.border }}
    >
      <span className="size-1.5 rounded-full" style={{ background: tone.fg }} />
      {localized(URGENCY_LABEL[urgency], lang)}
    </span>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <span className="text-[11.5px] text-slate-400">{label}</span>
      <span className="text-right text-[11.5px] font-medium text-slate-100">{value}</span>
    </div>
  );
}

export function EmergencySummaryCard({
  summary,
  lang = "en",
  compact = false,
  className,
}: {
  summary: IntakeSummary;
  lang?: Lang;
  compact?: boolean;
  className?: string;
}) {
  const category = localized(CATEGORY_LABEL[summary.category], lang);
  return (
    <div
      className={cn(
        "rounded-xl border border-[#1c3a63]/70 bg-[#081a33]/80",
        compact ? "p-3" : "p-3.5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[12px] font-semibold text-white">
          <span className="grid size-6 place-items-center rounded-lg bg-blue-500/15 text-blue-300">
            <Activity className="size-3.5" />
          </span>
          Emergency Summary
        </p>
        <UrgencyPill urgency={summary.urgency} lang={lang} />
      </div>

      <div className="mt-2.5 grid gap-1 text-[11.5px]">
        <div className="flex items-center gap-2">
          <span className="w-[92px] shrink-0 text-slate-400">Category</span>
          <span className="font-medium text-slate-100">{category}</span>
        </div>
      </div>

      {summary.symptoms.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {summary.symptoms.map((s) => (
            <span
              key={s}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10.5px] font-medium text-slate-200"
            >
              {s}
            </span>
          ))}
        </div>
      )}

      {!compact && (
        <div className="mt-2 divide-y divide-white/[0.06] border-t border-white/[0.06]">
          <Row label="Conscious & responding" value={triStateLabel(summary.conscious, lang)} />
          <Row
            label="Breathing difficulty"
            value={
              <span className="inline-flex items-center gap-1.5">
                <Wind className="size-3 text-slate-400" />
                {triStateLabel(summary.breathingDifficulty, lang)}
              </span>
            }
          />
          <Row label="Significant bleeding" value={triStateLabel(summary.severeBleeding, lang)} />
          <Row label="Symptom onset" value={summary.onsetLabel ?? "Not known"} />
        </div>
      )}

      {summary.redFlags.length > 0 && (
        <div className="mt-2.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-2">
          <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-rose-200">
            <AlertTriangle className="size-3" /> Emergency signs reported
          </p>
          <ul className="mt-1 space-y-0.5 text-[11px] leading-snug text-rose-100/90">
            {summary.redFlags.map((f) => (
              <li key={f}>• {localized(RED_FLAG_LABEL[f], lang)}</li>
            ))}
          </ul>
        </div>
      )}

      {!compact && (
        <div className="mt-2.5 rounded-lg bg-white/[0.03] px-2.5 py-2">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">
            <HeartPulse className="size-3 text-rose-300" /> Why this urgency
          </p>
          <ul className="mt-1 space-y-0.5 text-[10.5px] leading-snug text-slate-300">
            {summary.urgencyBasis.map((b) => (
              <li key={b}>• {localized(BASIS_LABEL[b], lang)}</li>
            ))}
          </ul>
        </div>
      )}

      {!compact && (
        <p className="mt-2.5 text-[10px] leading-relaxed text-slate-500">{summary.disclaimer}</p>
      )}
    </div>
  );
}
