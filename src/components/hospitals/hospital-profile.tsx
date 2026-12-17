"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity, AlertTriangle, BedDouble, Building2, Check, Clock, History, Stethoscope, X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Label, Select, StatusPill } from "@/components/ui";
import { EmergencyMap } from "@/components/maps/emergency-map";
import { categoryMeta, PROVENANCE_META, READINESS_META } from "@/lib/domain";
import { clockTime, cn, relativeTime } from "@/lib/utils";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { HospitalProfile } from "@/lib/data/hospitals";

const STATUS_OPTIONS = {
  bed: ["available", "limited", "unavailable", "unknown"],
  specialist: ["available", "on_call", "unavailable", "unknown"],
  equipment: ["operational", "limited", "unavailable", "unknown"],
  facility: ["available", "limited", "unavailable", "unknown"],
} as const;

export function HospitalProfileView({ profile, nowIso }: { profile: HospitalProfile; nowIso: string }) {
  const router = useRouter();
  const nowMs = new Date(nowIso).getTime();
  const updateResource = useMutation(api.hospitalOps.updateResource);
  const updateStatus = useMutation(api.hospitalOps.updateStatus);
  const updateReceivingStatus = useMutation(api.hospitalOps.updateReceivingStatus);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "capacity" | "incoming" | "history">("overview");
  const [editKey, setEditKey] = useState<string | null>(null);
  const [editMin, setEditMin] = useState<string>("");
  const [editTotal, setEditTotal] = useState<string>("");
  const [reason, setReason] = useState("");

  const h = profile.hospital;
  const meta = READINESS_META[profile.readiness?.level ?? "unknown"] ?? READINESS_META.unknown;

  async function saveResource(key: string, available: string, total: string) {
    setBusy(key);
    try {
      await updateResource({
        hospitalId: h.id as Id<"hospitals">,
        resourceKey: key,
        availableCount: available === "" ? null : Number(available),
        totalCount: total === "" ? null : Number(total),
      });
      toast.success("Bed availability updated", { description: "Recorded with your name and the previous value." });
      setEditKey(null);
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the bed count.");
    } finally {
      setBusy(null);
    }
  }

  async function saveStatus(key: string, kind: keyof typeof STATUS_OPTIONS, status: string) {
    setBusy(key);
    try {
      await updateStatus({
        hospitalId: h.id as Id<"hospitals">,
        kind: kind === "specialist" ? "specialist" : kind === "equipment" ? "equipment" : "capability",
        key,
        status,
        note: reason || undefined,
      });
      toast.success("Readiness updated");
      setEditKey(null);
      setReason("");
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update readiness.");
    } finally {
      setBusy(null);
    }
  }

  async function setReceiving(status: string) {
    setBusy("receiving");
    try {
      await updateReceivingStatus({
        hospitalId: h.id as Id<"hospitals">,
        status,
        note: reason || undefined,
      });
      toast.success(`Receiving status set to ${status}`);
      setReason("");
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update receiving status.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/hospitals" className="text-[12px] font-medium text-[var(--color-plum-400)] hover:text-[var(--color-plum)]">
            Hospital network
          </Link>
          <h1 className="mt-1 text-h1 text-[var(--color-plum)]">{h.name}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--color-plum-600)]">
            <span className="inline-flex items-center gap-1">
              <Building2 className="size-3.5" /> {h.type.replace("_", " ")}
            </span>
            <span>{h.locality ?? "Mumbai"}{h.wardCode ? ` · Ward ${h.wardCode}` : ""}</span>
            <Badge fg={PROVENANCE_META[h.receivingProvenance]?.fg} bg={PROVENANCE_META[h.receivingProvenance]?.bg}>
              {PROVENANCE_META[h.receivingProvenance]?.label ?? h.receivingProvenance}
            </Badge>
            <Badge fg={h.verification === "verified" ? "#43866A" : "#D69A45"} bg={h.verification === "verified" ? "#E6F1EC" : "#FBF3E6"}>
              {h.verification}
            </Badge>
          </p>
        </div>
        <div className="text-right">
          <StatusPill label={meta.label} fg={meta.fg} bg={meta.bg} />
          <p className="mt-1 text-[11px] text-[var(--color-plum-400)]">
            data quality: {profile.readiness?.confidence ?? "unknown"} · threshold {h.freshnessMinutes} min
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<Activity className="size-4" />} label="Readiness" value={meta.label} sub={meta.description} />
        <Metric
          icon={<BedDouble className="size-4" />}
          label="ICU beds"
          value={
            profile.resources.find((r) => r.key === "icu_bed")?.available === null ||
            profile.resources.find((r) => r.key === "icu_bed") === undefined
              ? "Unknown"
              : `${profile.resources.find((r) => r.key === "icu_bed")?.available} / ${profile.resources.find((r) => r.key === "icu_bed")?.total ?? "?"}`
          }
          sub={`reported ${relativeTime(profile.resources.find((r) => r.key === "icu_bed")?.reportedAt, nowMs)}`}
        />
        <Metric
          icon={<Stethoscope className="size-4" />}
          label="Specialists available"
          value={String(profile.specialists.filter((s) => s.status === "available").length)}
          sub={`${profile.specialists.filter((s) => s.status === "on_call").length} on call`}
        />
        <Metric
          icon={<Clock className="size-4" />}
          label="Incoming"
          value={String(profile.incoming.length)}
          sub={profile.incoming.length ? "expected or arrived" : "none expected"}
        />
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-hairline)] pb-2">
        {[
          { key: "overview", label: "Overview", icon: Building2 },
          { key: "capacity", label: "Capacity & specialists", icon: BedDouble },
          { key: "incoming", label: "Incoming emergencies", icon: Activity },
          { key: "history", label: "Readiness history", icon: History },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key as typeof tab)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium",
                tab === t.key ? "bg-[var(--color-plum)] text-white" : "text-[var(--color-plum-600)] hover:bg-[var(--color-lavender-soft)]",
              )}
            >
              <Icon className="size-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader title="Readiness against the general template" subtitle="Per-emergency readiness is computed at match time" />
            <div className="px-4 pb-4">
              {!profile.readiness || profile.readiness.items.length === 0 ? (
                <EmptyState
                  title="No capability data reported"
                  description="This hospital has not reported facilities, beds or specialists. Unknown is not treated as available."
                  icon={<AlertTriangle className="size-6" />}
                />
              ) : (
                <ul className="space-y-1">
                  {profile.readiness.items.map((it) => (
                    <li key={it.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1.5 odd:bg-[var(--color-canvas)]">
                      <span className="text-[12px] text-[var(--color-plum-800)]">{it.key.replace(/_/g, " ")}</span>
                      <span className="flex items-center gap-1.5">
                        <Badge fg={PROVENANCE_META[it.provenance]?.fg} bg={PROVENANCE_META[it.provenance]?.bg}>
                          {PROVENANCE_META[it.provenance]?.label ?? it.provenance}
                        </Badge>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                            it.verdict === "met" && "bg-[var(--color-ready-soft)] text-[var(--color-ready)]",
                            it.verdict === "not_met" && "bg-[var(--color-unavailable-soft)] text-[var(--color-unavailable)]",
                            (it.verdict === "unknown" || it.verdict === "stale") && "bg-[var(--color-unknown-soft)] text-[var(--color-unknown)]",
                          )}
                        >
                          {it.verdict.replace("_", " ")}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <div className="space-y-3">
            <EmergencyMap
              className="h-[300px] w-full"
              center={h.lat !== null && h.lon !== null ? [h.lon, h.lat] : undefined}
              zoom={15}
              markers={
                h.lat !== null && h.lon !== null
                  ? [{ id: h.id, lat: h.lat, lon: h.lon, kind: "hospital", label: h.shortName ?? h.name, color: meta.fg }]
                  : []
              }
            />
            <Card className="p-4">
              <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Data provenance</p>
              <dl className="mt-2 space-y-1 text-[11.5px]">
                <Row k="Feed type" v={h.feedType.replace("_", " ")} />
                <Row k="Feed state" v={h.simFeedState} />
                <Row k="Source" v={h.sourceName ?? "—"} />
                <Row k="Source ref" v={h.sourceRef ?? "—"} />
                <Row k="Retrieved" v={h.sourceRetrievedAt ? clockTime(h.sourceRetrievedAt) : "—"} />
                <Row k="Receiving updated" v={relativeTime(h.receivingUpdatedAt, nowMs)} />
              </dl>
              <p className="mt-2 text-[10.5px] leading-relaxed text-[var(--color-plum-400)]">
                Hospital names and coordinates are real OpenStreetMap data. Capacity, specialist and equipment values
                are simulated for this demonstration.
              </p>
            </Card>
          </div>
        </div>
      )}

      {tab === "capacity" && (
        <div className="space-y-4">
          {profile.canEdit && (
            <Card className="p-4">
              <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">Report receiving status</p>
              <p className="mt-0.5 text-[11px] text-[var(--color-plum-400)]">
                This is what dispatch sees. Every change is logged with your name and the previous value.
              </p>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <div className="min-w-[180px] flex-1">
                  <Label htmlFor="note">Note (optional)</Label>
                  <Input id="note" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. ICU full, diverting trauma" />
                </div>
                {["accepting", "restricted", "diverting", "closed"].map((s) => (
                  <Button
                    key={s}
                    size="sm"
                    variant={h.receivingStatus === s ? "primary" : "secondary"}
                    onClick={() => setReceiving(s)}
                    loading={busy === "receiving"}
                  >
                    {s}
                  </Button>
                ))}
              </div>
            </Card>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Beds" subtitle="Counts are what the hospital reports, not a live integration" />
              <div className="space-y-1.5 px-4 pb-4">
                {profile.resources.map((r) => (
                  <div key={r.key} className="rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">{r.label}</p>
                        <p className="text-[11px] text-[var(--color-plum-600)]">
                          {r.available === null ? "Not reported" : `${r.available} available of ${r.total ?? "?"}`} ·{" "}
                          {relativeTime(r.reportedAt, nowMs)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge fg={PROVENANCE_META[r.provenance]?.fg} bg={PROVENANCE_META[r.provenance]?.bg}>
                          {PROVENANCE_META[r.provenance]?.label ?? r.provenance}
                        </Badge>
                        {profile.canEdit && (
                          <Button size="sm" variant="ghost" onClick={() => { setEditKey(r.key); setEditMin(String(r.available ?? "")); setEditTotal(String(r.total ?? "")); }}>
                            Update
                          </Button>
                        )}
                      </div>
                    </div>
                    {editKey === r.key && (
                      <div className="mt-2 flex flex-wrap items-end gap-2 border-t border-[var(--color-hairline)] pt-2">
                        <div className="w-24">
                          <Label htmlFor={`avail-${r.key}`}>Available</Label>
                          <Input id={`avail-${r.key}`} type="number" min={0} value={editMin} onChange={(e) => setEditMin(e.target.value)} />
                        </div>
                        <div className="w-24">
                          <Label htmlFor={`total-${r.key}`}>Total</Label>
                          <Input id={`total-${r.key}`} type="number" min={0} value={editTotal} onChange={(e) => setEditTotal(e.target.value)} />
                        </div>
                        <Button size="sm" onClick={() => saveResource(r.key, editMin, editTotal)} loading={busy === r.key}>
                          <Check className="size-3.5" /> Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditKey(null)}>
                          <X className="size-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Specialists" subtitle="Duty status as reported by the hospital" />
              <div className="space-y-1.5 px-4 pb-4">
                {profile.specialists.map((s) => (
                  <div key={s.key} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <div>
                      <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">{s.label}</p>
                      <p className="text-[11px] text-[var(--color-plum-600)]">
                        {s.status.replace("_", " ")} · {relativeTime(s.reportedAt, nowMs)}
                      </p>
                    </div>
                    {profile.canEdit ? (
                      <Select
                        value={s.status}
                        onChange={(e) => saveStatus(s.key, "specialist", e.target.value)}
                        className="w-auto py-1 text-[11.5px]"
                        aria-label={`${s.label} status`}
                      >
                        {STATUS_OPTIONS.specialist.map((o) => (
                          <option key={o} value={o}>{o.replace("_", " ")}</option>
                        ))}
                      </Select>
                    ) : (
                      <Badge fg={PROVENANCE_META[s.provenance]?.fg} bg={PROVENANCE_META[s.provenance]?.bg}>
                        {PROVENANCE_META[s.provenance]?.label ?? s.provenance}
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Facilities" subtitle="Emergency capabilities" />
              <div className="space-y-1.5 px-4 pb-4">
                {profile.capabilities.map((c) => (
                  <div key={c.key} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <p className="text-[12.5px] font-medium text-[var(--color-plum)]">{c.label}</p>
                    {profile.canEdit ? (
                      <Select
                        value={c.status}
                        onChange={(e) => saveStatus(c.key, "facility", e.target.value)}
                        className="w-auto py-1 text-[11.5px]"
                        aria-label={`${c.label} status`}
                      >
                        {STATUS_OPTIONS.facility.map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </Select>
                    ) : (
                      <Badge fg={PROVENANCE_META[c.provenance]?.fg} bg={PROVENANCE_META[c.provenance]?.bg}>
                        {c.status} · {PROVENANCE_META[c.provenance]?.label ?? c.provenance}
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Equipment" subtitle="Operational status" />
              <div className="space-y-1.5 px-4 pb-4">
                {profile.equipment.map((e) => (
                  <div key={e.key} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <div>
                      <p className="text-[12.5px] font-medium text-[var(--color-plum)]">{e.label}</p>
                      <p className="text-[11px] text-[var(--color-plum-600)]">{e.available ?? "?"} available</p>
                    </div>
                    {profile.canEdit ? (
                      <Select
                        value={e.status}
                        onChange={(ev) => saveStatus(e.key, "equipment", ev.target.value)}
                        className="w-auto py-1 text-[11.5px]"
                        aria-label={`${e.label} status`}
                      >
                        {STATUS_OPTIONS.equipment.map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </Select>
                    ) : (
                      <Badge fg={PROVENANCE_META[e.provenance]?.fg} bg={PROVENANCE_META[e.provenance]?.bg}>
                        {e.status} · {PROVENANCE_META[e.provenance]?.label ?? e.provenance}
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "incoming" && (
        <Card>
          <CardHeader title="Incoming emergencies" subtitle="Cases routed to this hospital" />
          <div className="px-4 pb-4">
            {profile.incoming.length === 0 ? (
              <EmptyState title="No incoming patients" description="Cases appear here once a dispatcher approves this hospital as the destination." />
            ) : (
              <ul className="space-y-1.5">
                {profile.incoming.map((i) => (
                  <li key={i.caseId} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                    <div>
                      <Link href={`/emergencies/${i.caseId}`} className="font-mono text-[12px] font-semibold text-[var(--color-plum)] hover:underline">
                        {i.caseNumber}
                      </Link>
                      <p className="text-[11px] text-[var(--color-plum-600)]">
                        {categoryMeta(i.category).label} · {i.status} · ETA {clockTime(i.etaAt)}
                      </p>
                    </div>
                    <Badge fg="var(--color-plum)" bg="var(--color-lavender-soft)">
                      pre-alert {i.preAlertStatus ?? "not sent"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}

      {tab === "history" && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader title="Change log" subtitle="Who changed what, when, and from what value" />
            <div className="px-4 pb-4">
              {profile.history.length === 0 ? (
                <EmptyState title="No changes recorded" description="Updates to capacity and specialists will appear here." />
              ) : (
                <ul className="space-y-1.5">
                  {profile.history.map((e) => (
                    <li key={e.id} className="rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                      <p className="text-[12px] font-medium text-[var(--color-plum)]">
                        {e.itemKey.replace(/_/g, " ")} <span className="text-[var(--color-plum-400)]">· {e.table.replace("hospital_", "")}</span>
                      </p>
                      <p className="text-[11px] text-[var(--color-plum-600)]">
                        {clockTime(e.changedAt)} · {e.changedBy ?? "system"} · {e.reason ?? "update"}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[var(--color-plum-400)]">
                        {JSON.stringify(e.oldValue)} → {JSON.stringify(e.newValue)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Readiness snapshots" subtitle="Recent scheduled captures (about every 30 minutes)" />
            <div className="px-4 pb-4">
              {profile.snapshots.length === 0 ? (
                <EmptyState title="No snapshots" description="Snapshots are captured by the scheduled job." />
              ) : (
                <ul className="space-y-1">
                  {profile.snapshots.map((s) => (
                    <li key={s.capturedAt} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 odd:bg-[var(--color-canvas)]">
                      <span className="text-[11.5px] tnum text-[var(--color-plum-600)]">{clockTime(s.capturedAt)}</span>
                      <span className="text-[11.5px] text-[var(--color-plum-800)]">
                        ICU {s.icuAvailable ?? "?"} · {s.specialists ?? "?"} specialists
                      </span>
                      <Badge fg={(READINESS_META[s.level] ?? READINESS_META.unknown).fg} bg={(READINESS_META[s.level] ?? READINESS_META.unknown).bg}>
                        {(READINESS_META[s.level] ?? READINESS_META.unknown).label}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      )}

      {pending && <p className="text-[11px] text-[var(--color-plum-400)]">Refreshing…</p>}
    </div>
  );
}

function Metric({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <Card className="p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">
        {icon} {label}
      </p>
      <p className="mt-1 text-[20px] font-semibold tnum text-[var(--color-plum)]">{value}</p>
      <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--color-plum-600)]">{sub}</p>
    </Card>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[var(--color-plum-400)]">{k}</dt>
      <dd className="text-right text-[var(--color-plum-800)]">{v}</dd>
    </div>
  );
}
