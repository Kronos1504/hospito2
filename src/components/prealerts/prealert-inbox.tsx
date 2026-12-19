"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PreAlertReviewNotice } from "@/components/prealerts/prealert-review-notice";
import { Bell, Check, CheckCircle2, Clock, Inbox, TriangleAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, EmptyState, StatusPill, Textarea } from "@/components/ui";
import { categoryMeta, PRE_ALERT_STATUS_META } from "@/lib/domain";
import { clockTime, cn, relativeTime } from "@/lib/utils";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { PreAlertInboxRow } from "@/lib/data/fleet";

const FILTERS = ["pending", "active", "closed", "all"] as const;

export function PreAlertInbox({
  rows,
  canRespond,
  nowIso,
}: {
  rows: PreAlertInboxRow[];
  canRespond: boolean;
  nowIso: string;
}) {
  const router = useRouter();
  const ackPreAlert = useMutation(api.lifecycle.ackPreAlert);
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("pending");
  const [selected, setSelected] = useState<string | null>(rows[0]?.id ?? null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const now = new Date(nowIso).getTime();

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (filter === "pending") return ["SENT", "DELIVERED", "ACKNOWLEDGED"].includes(r.status);
      if (filter === "active") return ["ACCEPTED", "PREPARING", "READY"].includes(r.status);
      if (filter === "closed") return ["REJECTED", "EXPIRED", "CANCELLED"].includes(r.status);
      return true;
    });
  }, [rows, filter]);

  const sel = rows.find((r) => r.id === selected) ?? filtered[0] ?? null;

  async function respond(response: string) {
    if (!sel) return;
    if (response === "rejected" && note.trim().length < 4) {
      toast.error("Give a short reason for declining.");
      return;
    }
    setBusy(response);
    try {
      await ackPreAlert({
        preAlertId: sel.id as never,
        response,
        note: note || undefined,
        missing: [],
      });
      toast.success(`Pre-alert ${response.replace("_", " ")}`);
      setNote("");
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the pre-alert.");
    } finally {
      setBusy(null);
    }
  }

  const pendingCount = rows.filter((r) => ["SENT", "DELIVERED", "ACKNOWLEDGED"].includes(r.status)).length;
  const preStatus = sel?.status ?? "";
  const canAccept = ["SENT", "DELIVERED", "ACKNOWLEDGED"].includes(preStatus);
  const canPrepare = ["SENT", "DELIVERED", "ACKNOWLEDGED", "ACCEPTED"].includes(preStatus);
  const canReady = ["SENT", "DELIVERED", "ACKNOWLEDGED", "ACCEPTED", "PREPARING"].includes(preStatus);
  const canClarify = ["SENT", "DELIVERED", "ACKNOWLEDGED"].includes(preStatus);

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
          Hospital pre-alert
        </p>
        <h1 className="text-h1 text-[var(--color-plum)]">Incoming emergencies</h1>
        <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
          {pendingCount} awaiting your acknowledgement. A delivered notification is not an acknowledgement — this
          inbox only records what a person confirmed.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-full px-3 py-1.5 text-[12px] font-medium capitalize",
              filter === f ? "bg-[var(--color-plum)] text-white" : "bg-[var(--color-card-primary)] text-[var(--color-plum-600)] border border-[var(--color-hairline)]",
            )}
          >
            {f}
            {f === "pending" && pendingCount > 0 ? ` (${pendingCount})` : ""}
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Card>
          <CardHeader title="Pre-alerts" subtitle={`${filtered.length} in this view`} />
          <div className="max-h-[600px] overflow-y-auto px-2 pb-3">
            {filtered.length === 0 ? (
              <EmptyState
                title="Nothing here"
                description={filter === "pending" ? "No pre-alerts are waiting for acknowledgement." : "No pre-alerts in this view."}
                icon={<Inbox className="size-6" />}
              />
            ) : (
              <ul className="space-y-1">
                {filtered.map((r) => {
                  const meta = PRE_ALERT_STATUS_META[r.status] ?? PRE_ALERT_STATUS_META.SENT;
                  const cat = categoryMeta(r.category);
                  const overdue = r.etaAt ? new Date(r.etaAt).getTime() - now < 5 * 60 * 1000 : false;
                  return (
                    <li key={r.id}>
                      <button
                        onClick={() => setSelected(r.id)}
                        className={cn(
                          "w-full rounded-[var(--radius-tile)] px-2.5 py-2 text-left",
                          sel?.id === r.id ? "bg-[var(--color-lavender-soft)]" : "hover:bg-[var(--color-canvas)]",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[var(--color-plum)]">
                              <span className="size-2 rounded-full" style={{ background: cat.color }} />
                              {r.caseNumber}
                            </p>
                            <p className="text-[11px] text-[var(--color-plum-600)]">
                              {cat.label} · {r.acuity} · {r.hospitalName}
                            </p>
                          </div>
                          <StatusPill label={meta.label} fg={meta.fg} bg={meta.bg} />
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--color-plum-400)]">
                          <span className={cn("inline-flex items-center gap-1", overdue && "text-[var(--color-unavailable)]")}>
                            <Clock className="size-3" /> ETA {clockTime(r.etaAt)}
                          </span>
                          <span>· sent {relativeTime(r.createdAt, now)}</span>
                          {r.previousEtaAt && <span className="text-[var(--color-limited)]">· ETA changed</span>}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        {sel ? (
          <Card>
            <CardHeader
              title={`${sel.caseNumber} · ${categoryMeta(sel.category).label}`}
              subtitle={`${sel.hospitalName} · case status ${sel.caseStatus.replace(/_/g, " ")}`}
              action={
                <Link href={`/emergencies/${sel.caseId}`} className="text-[12px] font-semibold text-[var(--color-plum)] underline underline-offset-4">
                  Open case
                </Link>
              }
            />
            <div className="space-y-3 px-4 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill
                  label={(PRE_ALERT_STATUS_META[sel.status] ?? PRE_ALERT_STATUS_META.SENT).label}
                  fg={(PRE_ALERT_STATUS_META[sel.status] ?? PRE_ALERT_STATUS_META.SENT).fg}
                  bg={(PRE_ALERT_STATUS_META[sel.status] ?? PRE_ALERT_STATUS_META.SENT).bg}
                />
                <Badge fg="var(--color-plum)" bg="var(--color-tile)">ETA {clockTime(sel.etaAt)}</Badge>
                {sel.previousEtaAt && (
                  <Badge fg="#D69A45" bg="#FBF3E6">was {clockTime(sel.previousEtaAt)}</Badge>
                )}
                {sel.ambulanceCallSign && <Badge fg="var(--color-plum-600)" bg="var(--color-tile)">{sel.ambulanceCallSign}</Badge>}
              </div>

              <PreAlertReviewNotice createdAt={sel.createdAt} updatedAt={sel.etaUpdatedAt} active={!["REJECTED", "EXPIRED", "CANCELLED"].includes(sel.status)} />
              {sel.clinicalSummary && (
                <div className="rounded-[var(--radius-tile)] bg-[var(--color-canvas)] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">
                    Clinical summary (as reported)
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--color-plum-800)]">{sel.clinicalSummary}</p>
                </div>
              )}

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-[var(--radius-tile)] bg-[var(--color-canvas)] p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">Required facilities</p>
                  <ul className="mt-1 space-y-0.5">
                    {sel.requiredFacilities.length === 0 ? (
                      <li className="text-[11px] text-[var(--color-plum-400)]">None listed</li>
                    ) : (
                      sel.requiredFacilities.map((f) => <li key={f} className="text-[11.5px] text-[var(--color-plum-800)]">· {f}</li>)
                    )}
                  </ul>
                </div>
                <div className="rounded-[var(--radius-tile)] bg-[var(--color-canvas)] p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">Required specialists</p>
                  <ul className="mt-1 space-y-0.5">
                    {sel.requiredSpecialists.length === 0 ? (
                      <li className="text-[11px] text-[var(--color-plum-400)]">None listed</li>
                    ) : (
                      sel.requiredSpecialists.map((f) => <li key={f} className="text-[11.5px] text-[var(--color-plum-800)]">· {f}</li>)
                    )}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ["Sent", sel.createdAt],
                  ["Acknowledged", sel.acknowledgedAt],
                  ["Accepted", sel.acceptedAt],
                  ["Preparing", sel.preparingAt],
                ].map(([label, at]) => (
                  <div key={label as string} className="rounded-lg bg-[var(--color-canvas)] px-2 py-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">{label}</p>
                    <p className="text-[11.5px] tnum text-[var(--color-plum)]">{at ? clockTime(at as string) : "—"}</p>
                  </div>
                ))}
              </div>

              {sel.rejectionReason && (
                <p className="rounded-lg bg-[var(--color-unavailable-soft)] px-2.5 py-1.5 text-[11.5px] text-[var(--color-unavailable)]">
                  Declined: {sel.rejectionReason}
                </p>
              )}

              {canRespond && canReady ? (
                <div className="space-y-2 border-t border-[var(--color-hairline)] pt-3">
                  <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Note for dispatch (required to decline)"
                    className="min-h-[56px]"
                  />
                  <div className="flex flex-wrap gap-2">
                    {canAccept && (
                      <Button size="sm" onClick={() => respond("accepted")} loading={busy === "accepted"}>
                        <CheckCircle2 className="size-3.5" /> Accept patient
                      </Button>
                    )}
                    {canPrepare && (
                      <Button size="sm" variant="secondary" onClick={() => respond("preparing")} loading={busy === "preparing"}>
                        Preparing
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => respond("ready")} loading={busy === "ready"}>
                      <Check className="size-3.5" /> Team ready
                    </Button>
                    {canClarify && (
                      <Button size="sm" variant="secondary" onClick={() => respond("clarification_requested")} loading={busy === "clarification_requested"}>
                        Request clarification
                      </Button>
                    )}
                    <Button size="sm" variant="danger" onClick={() => respond("rejected")} loading={busy === "rejected"}>
                      <XCircle className="size-3.5" /> Decline
                    </Button>
                  </div>
                  <p className="flex items-center gap-1.5 text-[10.5px] text-[var(--color-plum-400)]">
                    <TriangleAlert className="size-3" /> Declining reroutes the case and notifies dispatch immediately.
                  </p>
                </div>
              ) : (
                !canRespond && (
                  <p className="rounded-lg bg-[var(--color-tile)] px-2.5 py-1.5 text-[11.5px] text-[var(--color-plum-600)]">
                    <Bell className="mr-1 inline size-3" />
                    You are viewing this as dispatch. Only the receiving hospital can acknowledge.
                  </p>
                )
              )}
            </div>
          </Card>
        ) : (
          <Card>
            <EmptyState title="Select a pre-alert" description="Choose a case from the list to review it." icon={<Bell className="size-6" />} />
          </Card>
        )}
      </div>

      {pending && <p className="text-[11px] text-[var(--color-plum-400)]">Refreshing…</p>}
    </div>
  );
}
