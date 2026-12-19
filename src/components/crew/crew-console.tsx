"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Ambulance, Check, CheckCircle2, Clock, Navigation, Phone, Radio, TriangleAlert, X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, EmptyState, StatusPill } from "@/components/ui";
import { EmergencyMap, type MapMarker } from "@/components/maps/emergency-map";
import { CASE_STATUS_LABEL, categoryMeta, type CaseStatus } from "@/lib/domain";
import { clockTime } from "@/lib/utils";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { nextCrewStatus, parseCrewQueue, type QueuedCrewUpdate } from "@/lib/crew-queue";

type CrewData = {
  assignment: { id: string; status: string; etaToScene: number | null; callSign: string | null };
  case: {
    id: string; caseNumber: string; category: string; acuity: string; status: string;
    address: string | null; landmark: string | null; locality: string | null; wardCode: string | null;
    description: string | null; symptoms: string[]; etaAt: string | null; sceneEtaAt: string | null;
    lat: number | null; lon: number | null;
    transferPending?: boolean; transferFrom?: { name: string; lat: number; lon: number } | null;
  };
  destination: { id: string; name: string; address: string | null; phone: string | null; lat: number | null; lon: number | null } | null;
  preAlert: { id: string; status: string; eta_at: string | null } | null;
};

const FLOW: Array<{ status: CaseStatus; label: string; hint: string }> = [
  { status: "EN_ROUTE_TO_SCENE", label: "En route to scene", hint: "Start navigation to the patient" },
  { status: "PATIENT_ONBOARD", label: "Patient onboard", hint: "Patient is in the vehicle" },
  { status: "EN_ROUTE_TO_HOSPITAL", label: "En route to hospital", hint: "Heading to the receiving hospital" },
  { status: "ARRIVED", label: "Arrived at hospital", hint: "Vehicle at the emergency department" },
];

export function CrewConsole({ data }: { data: CrewData | null }) {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const router = useRouter();
  const respondAssignment = useMutation(api.lifecycle.respondAssignment);
  const transitionCase = useMutation(api.lifecycle.transitionCase);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<Array<{ status: CaseStatus; at: string }>>([]);
  const [queueLoaded, setQueueLoaded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const queueRef = useRef<Array<{ status: CaseStatus; at: string }>>([]);
  const flushingRef = useRef(false);
  const queueKey = `hospito.crew.queue.${data?.case.id ?? "none"}`;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(queueKey);
        const list = parseCrewQueue(raw);
        queueRef.current = list;
        setOfflineQueue(list);
      } catch {
        queueRef.current = [];
        setOfflineQueue([]);
      }
      setQueueLoaded(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [queueKey]);

  function persistQueue(next: Array<{ status: CaseStatus; at: string }>) {
    queueRef.current = next;
    setOfflineQueue(next);
    try {
      window.localStorage.setItem(queueKey, JSON.stringify(next));
      setStorageAvailable(true);
    } catch {
      setStorageAvailable(false);
    }
  }

  const flushQueue = useCallback(async () => {
    if (!data || flushingRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    if (queueRef.current.length === 0) return;
    flushingRef.current = true;
    setSyncing(true);
    setSyncError(null);
    let remaining = [...queueRef.current];
    let synced = 0;
    try {
      while (remaining.length > 0) {
        const item = remaining[0];
        try {
          await transitionCase({
            caseId: data.case.id as Id<"emergencyCases">,
            to: item.status,
            payload: { source: "crew_app", queued_at: item.at },
          });
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : "Update could not be synced. Check the current case status.");
          break;
        }
        remaining = remaining.slice(1);
        synced++;
        queueRef.current = remaining;
        setOfflineQueue(remaining);
        try {
          window.localStorage.setItem(queueKey, JSON.stringify(remaining));
        } catch {
          // ignore storage errors
        }
      }
    } finally {
      flushingRef.current = false;
      setSyncing(false);
      if (synced > 0) {
        toast.success(`Synced ${synced} saved update(s)`);
        startTransition(() => router.refresh());
      }
    }
  }, [data, queueKey, router, startTransition, transitionCase]);

  useEffect(() => {
    if (queueLoaded) void flushQueue();
  }, [queueLoaded, flushQueue]);

  useEffect(() => {
    const onOnline = () => {
      void flushQueue();
    };
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(onOnline, 30_000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.clearInterval(timer);
    };
  }, [flushQueue]);

  async function respond(accept: boolean) {
    if (!data) return;
    setBusy("respond");
    try {
      await respondAssignment({
        assignmentId: data.assignment.id as Id<"ambulanceAssignments">,
        accept,
        reason: accept ? undefined : "Crew unavailable",
      });
      toast.success(accept ? "Assignment accepted" : "Assignment declined");
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not respond to the assignment.");
    } finally {
      setBusy(null);
    }
  }

  async function advance(to: CaseStatus) {
    if (!data) return;
    const queueUpdate = () => {
      if (queueRef.current.some(item => item.status === to)) return;
      persistQueue([...queueRef.current, { status: to, at: new Date().toISOString() }]);
      toast.warning("Update awaiting sync", { description: "Dispatch has not confirmed this update." });
    };
    if (!navigator.onLine || queueRef.current.length > 0) {
      queueUpdate();
      return;
    }
    setBusy("advance");
    try {
      await transitionCase({
        caseId: data.case.id as Id<"emergencyCases">,
        to,
        payload: { source: "crew_app" },
      });
      toast.success(`Status: ${CASE_STATUS_LABEL[to]}`);
      startTransition(() => router.refresh());
    } catch (err) {
      if (!navigator.onLine || err instanceof TypeError) queueUpdate();
      else toast.error(err instanceof Error ? err.message : "Could not update the case.");
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10">
        <Card className="p-6">
          <EmptyState
            title="No active assignment"
            description="When dispatch assigns you an emergency it appears here with the patient location and destination."
            icon={<Ambulance className="size-7" />}
          />
        </Card>
        <Card className="p-4">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--color-plum-600)]">
            <Radio className="size-3.5" /> Standing by
          </p>
          <p className="mt-1 text-[11.5px] text-[var(--color-plum-400)]">
            Keep this screen open. Assignments arrive as in-app notifications.
          </p>
        </Card>
      </div>
    );
  }

  const cat = categoryMeta(data.case.category);
  const nextStatus = nextCrewStatus(data.case.status, Boolean(data.case.transferPending), offlineQueue);
  const next = nextStatus ? {
    status: nextStatus,
    label: data.case.transferPending && nextStatus === "EN_ROUTE_TO_HOSPITAL"
      ? "Start approved transfer" : FLOW.find(f => f.status === nextStatus)?.label ?? nextStatus,
  } : null;

  const origin = data.case.transferFrom ?? { lat: data.case.lat, lon: data.case.lon };
  const markers: MapMarker[] = [];
  if (origin.lat !== null && origin.lon !== null) {
    markers.push({ id: "scene", lat: origin.lat, lon: origin.lon, kind: "incident", label: data.case.transferFrom?.name ?? "Patient", color: cat.color });
  }
  if (data.destination?.lat && data.destination?.lon) {
    markers.push({
      id: "dest",
      lat: data.destination.lat,
      lon: data.destination.lon,
      kind: "hospital",
      label: data.destination.name,
      color: "#43866A",
    });
  }

  const fitTo: [number, number][] = [];
  if (origin.lon !== null && origin.lat !== null) fitTo.push([origin.lon, origin.lat]);
  if (data.destination?.lon && data.destination?.lat) fitTo.push([data.destination.lon, data.destination.lat]);

  return (
    <div className="mx-auto max-w-md space-y-3 pb-8">
      {!online && (
        <div className="rounded-[var(--radius-tile)] bg-[var(--color-limited-soft)] px-3 py-2 text-[12px] text-[var(--color-limited)]">
          <TriangleAlert className="mr-1.5 inline size-3.5" />
          Offline. Showing the last loaded assignment. Status changes will be queued for sync when possible.
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 pt-4">
          <div>
            <p className="font-mono text-[12px] font-semibold text-[var(--color-plum)]">{data.case.caseNumber}</p>
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--color-plum)]">
              <span className="size-2 rounded-full" style={{ background: cat.color }} />
              {cat.label} · {data.case.acuity}
            </p>
          </div>
          <StatusPill
            label={CASE_STATUS_LABEL[data.case.status as CaseStatus] ?? data.case.status}
            fg="var(--color-plum)"
            bg="var(--color-lavender-soft)"
          />
        </div>

        {data.assignment.status === "pending_acceptance" && (
          <div className="mx-4 mt-3 rounded-[var(--radius-tile)] bg-[var(--color-lavender-soft)] p-3">
            <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">New assignment</p>
            <p className="mt-0.5 text-[11.5px] text-[var(--color-plum-600)]">
              Accept to begin routing. Scene ETA {data.assignment.etaToScene ?? "—"} min.
            </p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={() => respond(true)} loading={busy === "respond"}>
                <Check className="size-3.5" /> Accept
              </Button>
              <Button size="sm" variant="secondary" onClick={() => respond(false)} loading={busy === "respond"}>
                <X className="size-3.5" /> Decline
              </Button>
            </div>
          </div>
        )}

        <div className="mt-3 px-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-400)]">{data.case.transferFrom ? "Transfer origin" : "Patient location"}</p>
          <p className="text-[13px] font-medium text-[var(--color-plum)]">{data.case.transferFrom?.name ?? data.case.address ?? "Address not recorded"}</p>
          {data.case.landmark && <p className="text-[11.5px] text-[var(--color-plum-600)]">{data.case.landmark}</p>}
          <p className="mt-0.5 text-[11px] text-[var(--color-plum-400)]">
            {data.case.locality ?? "Mumbai"} {data.case.wardCode ? `· Ward ${data.case.wardCode}` : ""}
          </p>
        </div>

        <EmergencyMap markers={markers} fitTo={fitTo.length ? fitTo : undefined} className="mt-3 h-[220px] w-full rounded-none border-x-0" />

        {data.destination && (
          <div className="px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-400)]">Destination</p>
            <p className="text-[13px] font-semibold text-[var(--color-plum)]">{data.destination.name}</p>
            <p className="text-[11.5px] text-[var(--color-plum-600)]">{data.destination.address ?? ""}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {data.case.etaAt && (
                <Badge fg="var(--color-plum)" bg="var(--color-tile)">
                  <Clock className="mr-1 size-3" /> ETA {clockTime(data.case.etaAt)}
                </Badge>
              )}
              {data.preAlert && (
                <Badge fg="#43866A" bg="#E6F1EC">pre-alert {data.preAlert.status.toLowerCase()}</Badge>
              )}
              {data.destination.phone && (
                <a href={`tel:${data.destination.phone}`} className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--color-plum)] underline underline-offset-2">
                  <Phone className="size-3" /> Call ED
                </a>
              )}
            </div>
            {origin.lat !== null && origin.lon !== null && data.destination.lat !== null && data.destination.lon !== null && <a
              href={`https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${origin.lat}%2C${origin.lon}%3B${data.destination.lat}%2C${data.destination.lon}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-plum)] text-[13px] font-semibold text-white"
            >
              <Navigation className="size-4" /> Open navigation
            </a>}
          </div>
        )}

        {data.case.description && (
          <div className="border-t border-[var(--color-hairline)] px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-400)]">Reported</p>
            <p className="text-[12px] leading-relaxed text-[var(--color-plum-800)]">{data.case.description}</p>
            {data.case.symptoms.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {data.case.symptoms.map((s) => (
                  <Badge key={s} fg="var(--color-plum-600)" bg="var(--color-tile)">{s}</Badge>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="border-t border-[var(--color-hairline)] p-4">
          {next ? (
            <Button className="w-full" size="lg" onClick={() => advance(next.status)} loading={busy === "advance"} disabled={syncing}>
              <CheckCircle2 className="size-4" /> {next.label}
            </Button>
          ) : data.case.status === "ARRIVED" ? (
            <p className="text-center text-[12px] text-[var(--color-plum-600)]">
              Handoff is recorded by the receiving hospital.
            </p>
          ) : (
            <p className="text-center text-[12px] text-[var(--color-plum-600)]">
              No further crew action for this status.
            </p>
          )}
          <p className="mt-2 text-center text-[10.5px] text-[var(--color-plum-400)]">
            Every status change is timestamped and attributed to you.
          </p>
        </div>
      </Card>

      {offlineQueue.length > 0 && (
        <Card className="p-3">
          <p className="text-[11.5px] font-semibold text-[var(--color-plum)]">
            {storageAvailable ? "Saved on this device — not synced yet" : "In memory only — device storage unavailable"}
          </p>
          <ul className="mt-1 space-y-0.5">
            {offlineQueue.map((q, i) => (
              <li key={i} className="text-[11px] text-[var(--color-plum-600)]">
                {CASE_STATUS_LABEL[q.status]} · saved {clockTime(q.at)}
              </li>
            ))}
          </ul>
          {syncError && <p className="mt-1 text-[11px] text-[var(--color-unavailable)]">Sync needs attention: {syncError}</p>}
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={() => void flushQueue()}
            loading={syncing}
          >
            Retry sync
          </Button>
        </Card>
      )}

      <p className="text-center text-[10.5px] text-[var(--color-plum-400)]">
        Assignments are sent by dispatch.
      </p>
      {pending && <p className="text-center text-[10.5px] text-[var(--color-plum-400)]">Syncing…</p>}
    </div>
  );
}
