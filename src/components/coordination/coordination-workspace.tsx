"use client";

import { useState, useMemo } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { toast } from "sonner";
import {
  Building2, Check, Handshake, Phone, Plus, Radio, ShieldAlert, Siren, TrafficCone, X,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Label, Select, Textarea } from "@/components/ui";
import { clockTime, relativeTime } from "@/lib/utils";

const KIND_META: Record<string, { label: string; icon: React.ElementType; fg: string; bg: string }> = {
  ambulance_108: { label: "108 service", icon: Siren, fg: "#B45309", bg: "#FEF3C7" },
  private_operator: { label: "Private operator", icon: Radio, fg: "#6D28D9", bg: "#EDE9FE" },
  municipal: { label: "Municipal / civic", icon: Building2, fg: "#1D4ED8", bg: "#DBEAFE" },
  police: { label: "Police", icon: ShieldAlert, fg: "#0F766E", bg: "#CCFBF1" },
};

const REQUEST_KINDS: Array<{ value: string; label: string }> = [
  { value: "traffic_assistance", label: "Traffic assistance (corridor clearance)" },
  { value: "police_escort", label: "Police escort" },
  { value: "interfacility_transfer", label: "Interfacility transfer" },
  { value: "108_handoff", label: "108 handoff" },
  { value: "information", label: "Information request" },
];

const STATUS_META: Record<string, { label: string; fg: string; bg: string }> = {
  open: { label: "Open", fg: "#B45309", bg: "#FEF3C7" },
  acknowledged: { label: "Acknowledged", fg: "#1D4ED8", bg: "#DBEAFE" },
  closed: { label: "Closed", fg: "#43866A", bg: "#E6F1EC" },
};

const INTEGRATION_META: Record<string, { label: string; fg: string; bg: string }> = {
  connected: { label: "API connected", fg: "#43866A", bg: "#E6F1EC" },
  manual_shared: { label: "Shared manually", fg: "#D69A45", bg: "#FBF3E6" },
  not_configured: { label: "No partner API · manual only", fg: "#64748B", bg: "#F1F5F9" },
};

export function CoordinationWorkspace() {
  const data = useQuery(api.coordination.overview, {});
  const createRequest = useMutation(api.coordination.createRequest);
  const updateRequest = useMutation(api.coordination.updateRequest);
  const [busy, setBusy] = useState<string | null>(null);
  const [agencyKey, setAgencyKey] = useState("mumbai_police_traffic");
  const [kind, setKind] = useState("traffic_assistance");
  const [caseId, setCaseId] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");

  const openCount = useMemo(
    () => (data?.requests ?? []).filter((r) => r.status !== "closed").length,
    [data],
  );

  async function submit() {
    if (note.trim().length < 4) {
      toast.error("Add a short note describing the request.");
      return;
    }
    setBusy("create");
    try {
      await createRequest({
        agencyKey,
        kind: kind as "traffic_assistance" | "police_escort" | "interfacility_transfer" | "108_handoff" | "information",
        caseId: caseId ? (caseId as Id<"emergencyCases">) : undefined,
        location: location.trim() || undefined,
        note: note.trim(),
      });
      toast.success("Request recorded. Contact the agency by phone to pass it on.");
      setNote("");
      setLocation("");
      setCaseId("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record the request.");
    } finally {
      setBusy(null);
    }
  }

  async function setStatus(requestId: string, status: "open" | "acknowledged" | "closed") {
    setBusy(requestId);
    try {
      await updateRequest({ requestId: requestId as Id<"agencyRequests">, status });
      toast.success(`Request marked ${status}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the request.");
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return <div className="py-16 text-center text-[13px] text-[var(--color-plum-400)]">Loading coordination overview…</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
            Multi-agency coordination
          </p>
          <h1 className="text-h1 text-[var(--color-plum)]">Agency coordination</h1>
          <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
            Partner agencies, shared incidents and manual coordination requests for 108, private operators,
            BMC civic teams and Mumbai Police. No partner API is connected: each request is a shared record
            that staff pass on by phone or radio, and every change is audited.
          </p>
        </div>
        <Badge fg="#64748B" bg="#F1F5F9">Partner APIs not configured · manual coordination</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data.agencies.map((a) => {
          const meta = KIND_META[a.kind] ?? KIND_META.municipal;
          const Icon = meta.icon;
          const integration = INTEGRATION_META[a.integrationStatus] ?? INTEGRATION_META.not_configured;
          return (
            <Card key={a.key} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-lg" style={{ background: meta.bg, color: meta.fg }}>
                    <Icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-semibold text-[var(--color-plum)]">{a.name}</p>
                    <p className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--color-plum-400)]">{meta.label}</p>
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[12px] leading-relaxed text-[var(--color-plum-600)]">{a.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <Badge fg={integration.fg} bg={integration.bg}>{integration.label}</Badge>
              </div>
              {a.notes && (
                <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--color-plum-400)]">
                  <Phone className="mt-0.5 size-3 shrink-0" /> {a.notes}
                </p>
              )}
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Raise a coordination request"
            subtitle={data.canManage ? "Record the request, then pass it to the agency by phone" : "Dispatch staff can raise requests"}
          />
          {data.canManage ? (
            <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="co-agency">Agency</Label>
                <Select id="co-agency" value={agencyKey} onChange={(e) => setAgencyKey(e.target.value)}>
                  {data.agencies.map((a) => (
                    <option key={a.key} value={a.key}>{a.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="co-kind">Request type</Label>
                <Select id="co-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                  {REQUEST_KINDS.map((k) => (
                    <option key={k.value} value={k.value}>{k.label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="co-case">Linked incident (optional)</Label>
                <Select id="co-case" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
                  <option value="">No linked case</option>
                  {data.activeCases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.caseNumber} · {c.status.replace(/_/g, " ")}{c.locationLabel ? ` · ${c.locationLabel}` : ""}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="co-loc">Location (optional)</Label>
                <Input
                  id="co-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. WEH southbound, Andheri flyover"
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="co-note">Note for the agency</Label>
                <Textarea
                  id="co-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What do you need, where and by when?"
                  className="min-h-[64px]"
                />
              </div>
              <div className="sm:col-span-2">
                <Button size="sm" onClick={() => void submit()} loading={busy === "create"}>
                  <Plus className="size-3.5" /> Record request
                </Button>
              </div>
            </div>
          ) : (
            <p className="px-4 pb-4 text-[12px] text-[var(--color-plum-400)]">
              You can view requests, but only dispatch staff can raise or update them.
            </p>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Shared active incidents"
            subtitle={`${data.activeCases.length} open cases that can be linked to a partner request`}
            action={<TrafficCone className="size-4 text-[var(--color-plum-400)]" />}
          />
          {data.activeCases.length === 0 ? (
            <EmptyState title="No active incidents" description="New emergencies will appear here." />
          ) : (
            <div className="max-h-[380px] space-y-1.5 overflow-y-auto px-4 pb-4">
              {data.activeCases.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-card-primary)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">
                      {c.caseNumber} · {c.category.replace(/_/g, " ")}
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-plum-400)]">
                      {c.locationLabel ?? `${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}`}
                      {c.receivingHospital ? ` · to ${c.receivingHospital}` : ""}
                      {" · "}
                      {clockTime(c.createdAt)} IST
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge fg="#6D28D9" bg="#EDE9FE">{c.acuity}</Badge>
                    <Badge fg="#252B35" bg="#EEF2F8">{c.status.replace(/_/g, " ")}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Coordination requests"
          subtitle={`${openCount} open or acknowledged · every change is written to the audit log`}
          action={<Handshake className="size-4 text-[var(--color-plum-400)]" />}
        />
        {data.requests.length === 0 ? (
          <EmptyState
            title="No requests yet"
            description="Raise a request above when a case needs traffic clearance, an escort or another agency."
            icon={<Handshake className="size-6" />}
          />
        ) : (
          <div className="space-y-2 px-4 pb-4">
            {data.requests.map((r) => {
              const meta = STATUS_META[r.status] ?? STATUS_META.open;
              return (
                <div
                  key={r.id}
                  className="rounded-[var(--radius-tile)] border border-[var(--color-hairline)] bg-[var(--color-card-primary)] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-[13px] font-semibold text-[var(--color-plum)]">{r.kindLabel}</p>
                        <Badge fg={meta.fg} bg={meta.bg}>{meta.label}</Badge>
                        {r.caseNumber && <Badge fg="#6D28D9" bg="#EDE9FE">Case {r.caseNumber}</Badge>}
                      </div>
                      <p className="mt-1 text-[12px] text-[var(--color-plum-600)]">
                        {r.agencyName}
                        {r.location ? ` · ${r.location}` : ""}
                      </p>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--color-plum)]">{r.note}</p>
                      <p className="mt-1 text-[10.5px] text-[var(--color-plum-400)]">
                        Raised by {r.createdByName ?? "staff"} · {relativeTime(r.createdAt)} · updated{" "}
                        {relativeTime(r.updatedAt)}
                      </p>
                    </div>
                    {data.canManage && (
                      <div className="flex items-center gap-1.5">
                        {r.status === "open" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy === r.id}
                            onClick={() => void setStatus(r.id, "acknowledged")}
                          >
                            <Check className="size-3.5" /> Acknowledge
                          </Button>
                        )}
                        {r.status !== "closed" ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy === r.id}
                            onClick={() => void setStatus(r.id, "closed")}
                          >
                            <X className="size-3.5" /> Close
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy === r.id}
                            onClick={() => void setStatus(r.id, "open")}
                          >
                            Reopen
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
