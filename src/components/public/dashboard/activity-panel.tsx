"use client";

import { ArrowRight, BellRing } from "lucide-react";
import { ACTIVITY_META, type ActivityEvent } from "@/lib/public-dashboard";
import { clockTime } from "@/lib/utils";
import { EmptyNote, Modal, Panel } from "./primitives";

function ActivityList({ events }: { events: ActivityEvent[] }) {
  if (events.length === 0) {
    return <EmptyNote>No recent network activity to show.</EmptyNote>;
  }
  return (
    <ol className="space-y-0">
      {events.map((e, i) => {
        const meta = ACTIVITY_META[e.kind];
        const last = i === events.length - 1;
        return (
          <li key={e.id} className="relative flex gap-2.5 pb-3 last:pb-0">
            <span className="relative flex w-3 shrink-0 justify-center">
              {!last && (
                <span className="absolute bottom-[-14px] top-3 w-px bg-white/[0.08]" aria-hidden="true" />
              )}
              <span
                className="relative z-10 mt-1 size-2.5 rounded-full"
                style={{ background: meta.color, boxShadow: `0 0 0 3px ${meta.color}26` }}
              />
            </span>
            <span className="w-9 shrink-0 pt-px text-[10.5px] tabular-nums leading-4 text-slate-500">
              {clockTime(e.time)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-medium leading-snug text-slate-100">{e.title}</span>
              <span className="mt-0.5 block truncate text-[10.5px] leading-snug text-slate-400">
                {e.detail}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function RecentActivityPanel({
  events,
  onViewAll,
}: {
  events: ActivityEvent[];
  onViewAll: () => void;
}) {
  return (
    <Panel id="activity" className="flex h-full scroll-mt-24 flex-col p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-500/15 text-blue-400">
            <BellRing className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-slate-100">
              Recent Activity
            </h2>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">Latest network events · from case records</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-semibold text-blue-400 transition-colors hover:text-blue-300"
        >
          View All <ArrowRight className="size-3.5" />
        </button>
      </div>
      <div className="gh-scroll mt-3 max-h-[236px] overflow-y-auto pr-1">
        <ActivityList events={events} />
      </div>
    </Panel>
  );
}

export function ActivityModal({
  events,
  onClose,
}: {
  events: ActivityEvent[];
  onClose: () => void;
}) {
  return (
    <Modal
      title="Emergency Activity"
      subtitle="Recent network events from case records · times in IST; locations are general areas only"
      onClose={onClose}
    >
      <div className="gh-scroll max-h-[62vh] overflow-y-auto pr-1">
        <ActivityList events={events} />
      </div>
      <p className="mt-4 text-[10.5px] leading-relaxed text-slate-500">
        Public activity feed: no patient names, clinical notes, case numbers or exact addresses are shown.
      </p>
    </Modal>
  );
}
