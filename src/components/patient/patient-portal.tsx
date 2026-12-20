"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, RotateCcw } from "lucide-react";
import { PatientShell } from "./patient-shell";
import { HomeView } from "./home-view";
import { AssistantChat, type RequestPhase } from "./assistant-chat";
import { TrackingView } from "./tracking-view";
import { Panel } from "@/components/public/dashboard/primitives";
import {
  buildSummary,
  greet,
  respond,
  setLanguage,
} from "@/lib/patient/assistant";
import type {
  AssistantState,
  ConversationLanguage,
  PatientRequestListItem,
  PatientRequestView,
} from "@/lib/patient/types";
import {
  getActiveRequestId,
  getClientId,
  loadConversation,
  resolveLocationLabel,
  saveConversation,
  setActiveRequestId,
  type SharedLocation,
} from "@/lib/patient/client";

export function PatientPortal({
  networkAvailable,
  hospitalCount,
}: {
  networkAvailable: boolean;
  hospitalCount: number;
}) {
  const [assistant, setAssistant] = useState<AssistantState>(() => loadConversation() ?? greet("en"));
  const [view, setView] = useState<PatientRequestView | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [location, setLocation] = useState<SharedLocation | null>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [requestPhase, setRequestPhase] = useState<RequestPhase>("idle");
  const [requestError, setRequestError] = useState<string | null>(null);
  const [previous, setPrevious] = useState<PatientRequestListItem[]>([]);
  const [previousLoading, setPreviousLoading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [aiMode, setAiMode] = useState<"ai" | "rules" | "unknown">("unknown");

  const clientRef = useRef<string>("");
  const lastNotificationRef = useRef<string | null>(null);
  const viewIdRef = useRef<string | null>(null);

  const refreshPrevious = useCallback(async () => {
    const cid = clientRef.current;
    if (!cid) return;
    setPreviousLoading(true);
    try {
      const res = await fetch(`/api/patient/requests?clientId=${encodeURIComponent(cid)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as { requests?: PatientRequestListItem[] };
        setPrevious(json.requests ?? []);
      }
    } catch {
      // Previous list is non-critical; keep whatever is already shown.
    } finally {
      setPreviousLoading(false);
    }
  }, []);

  const openRequest = useCallback(async (id: string, silent: boolean) => {
    try {
      const res = await fetch(`/api/patient/requests/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("not found");
      const json = (await res.json()) as { request?: PatientRequestView };
      if (!json.request) throw new Error("not found");
      lastNotificationRef.current = json.request.latestNotification?.id ?? null;
      setView(json.request);
      setActiveRequestId(json.request.id);
      setRequestPhase("done");
      if (!silent) setChatOpen(true);
    } catch {
      if (!silent) {
        toast.error("That emergency request is no longer available.");
      }
      setActiveRequestId(null);
    }
  }, []);

  // Hydrate from this browser: client id, saved conversation, active request.
  useEffect(() => {
    let cid = getClientId();
    if (!cid) {
      cid = `pat_local_${Math.random().toString(36).slice(2, 12)}`;
    }
    clientRef.current = cid;
    void refreshPrevious();
    const activeId = getActiveRequestId();
    // Restore in a microtask so the state update happens in a callback, not in the effect body.
    let cancelled = false;
    if (activeId) {
      void Promise.resolve().then(() => {
        if (!cancelled) void openRequest(activeId, true);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [openRequest, refreshPrevious]);

  // Persist the in-progress conversation so a reload does not lose intake answers.
  useEffect(() => {
    saveConversation(view ? null : assistant);
  }, [assistant, view]);

  // Poll the active request for live status, position, destination and timeline.
  const viewId = view?.id ?? null;
  const terminal = view?.status === "HANDED_OVER" || view?.status === "AMBULANCE_UNAVAILABLE";
  useEffect(() => {
    if (!viewId || terminal) return;
    let stopped = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/patient/requests/${viewId}`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { request?: PatientRequestView };
        if (!stopped && json.request) setView(json.request);
      } catch {
        // Network hiccup: keep the last known state and retry on the next tick.
      }
    };
    const timer = window.setInterval(() => void tick(), 1500);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [viewId, terminal]);

  // Notify on important new updates (assignment, destination change, arrival).
  useEffect(() => {
    if (!view) return;
    if (viewIdRef.current !== view.id) {
      viewIdRef.current = view.id;
      lastNotificationRef.current = view.latestNotification?.id ?? null;
      return;
    }
    const latest = view.latestNotification;
    if (!latest || latest.id === lastNotificationRef.current) return;
    lastNotificationRef.current = latest.id;
    if (latest.tone === "warning" || latest.tone === "critical") {
      toast.warning(latest.title, { description: latest.body });
    } else if (latest.id === "assigned" || latest.id === "arriving") {
      toast(latest.title, { description: latest.body });
    }
  }, [view]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (thinking) return;
      const base = assistant;
      // Show the patient's message at once, then let the server AI turn arrive.
      setAssistant((prev) => ({
        ...prev,
        messages: [
          ...prev.messages,
          { id: `local-${Date.now().toString(36)}`, role: "patient", text, at: Date.now(), kind: "text" },
        ],
      }));
      setThinking(true);
      try {
        const res = await fetch("/api/patient/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state: base, message: text }),
        });
        const json = (await res.json()) as { state?: AssistantState; ai?: boolean };
        if (!res.ok || !json.state) throw new Error("assistant unavailable");
        setAssistant(json.state);
        setAiMode(json.ai ? "ai" : "rules");
      } catch {
        // Server or AI unavailable: the rule-based engine answers locally.
        setAssistant(respond(base, text));
        setAiMode("rules");
      } finally {
        setThinking(false);
      }
    },
    [assistant, thinking],
  );

  const changeLanguage = useCallback(
    (lang: ConversationLanguage) => {
      if (thinking) return;
      setAssistant((prev) => setLanguage(prev, lang));
    },
    [thinking],
  );

  const useMyLocation = useCallback(() => {
    setLocationBusy(true);
    setLocationMessage(null);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocationBusy(false);
      setLocationMessage("This browser does not support location sharing. Choose a Mumbai area instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const named = await resolveLocationLabel(lat, lon, "Current location, Mumbai");
        setLocation({
          label: named.label,
          lat,
          lon,
          accuracyM: Math.round(pos.coords.accuracy),
          locality: named.locality,
          address: named.address,
          source: "gps",
          sharedAt: Date.now(),
        });
        setLocationBusy(false);
        setLocationMessage(null);
        toast.success("Location shared for this emergency request");
      },
      (err) => {
        setLocationBusy(false);
        setLocationMessage(
          err.code === 1
            ? "Location permission was denied. Allow location access, or choose a Mumbai area instead."
            : "Could not get your current location. Choose a Mumbai area instead.",
        );
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30_000 },
    );
  }, []);

  const changeLocation = useCallback(async (loc: SharedLocation) => {
    setLocation(loc);
    setLocationMessage(null);
    const named = await resolveLocationLabel(loc.lat, loc.lon, loc.label);
    setLocation((prev) =>
      prev && prev.lat === loc.lat && prev.lon === loc.lon
        ? {
            ...prev,
            locality: named.locality ?? prev.locality,
            address: named.address ?? prev.address,
            label: named.locality ? `${named.locality}, Mumbai` : prev.label,
          }
        : prev,
    );
  }, []);

  const submitRequest = useCallback(async () => {
    if (view || requestPhase === "submitting") return;
    const summary = assistant.summary ?? buildSummary(assistant.facts, assistant.lang);
    if (!location) {
      setRequestError(
        "Share your location first — tap “Use my location”, or choose a Mumbai area under the location card. Then request the ambulance.",
      );
      return;
    }
    setRequestError(null);
    setRequestPhase("submitting");
    try {
      const res = await fetch("/api/patient/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: clientRef.current,
          summary,
          location: {
            label: location.label,
            lat: location.lat,
            lon: location.lon,
            accuracyM: location.accuracyM,
            locality: location.locality,
            address: location.address,
            source: location.source,
            sharedAt: location.sharedAt,
          },
          conversation: {
            lang: assistant.lang,
            messages: assistant.messages.slice(-80).map((m) => ({
              id: m.id,
              role: m.role,
              text: m.text.slice(0, 2000),
              at: m.at,
              kind: m.kind ?? "text",
            })),
          },
        }),
      });
      const json = (await res.json()) as { request?: PatientRequestView; error?: string };
      if (!res.ok || !json.request) {
        throw new Error(json.error ?? "Could not create the emergency request.");
      }
      const created = json.request;
      setAssistant((prev) => ({
        ...prev,
        summary,
        stage: "summary",
        pending: null,
      }));
      lastNotificationRef.current = created.latestNotification?.id ?? null;
      viewIdRef.current = created.id;
      setActiveRequestId(created.id);
      setRequestPhase("done");
      setView(created);
      void refreshPrevious();
      toast.success(`Request recorded · ${created.emergencyId}`, {
        description: "Simulated dispatch started. Live updates appear in the tracking panel.",
      });
    } catch (err) {
      setRequestPhase("error");
      setRequestError(
        err instanceof Error
          ? `${err.message} Try again, or call 108 / 112 now.`
          : "Could not submit the request. Try again, or call 108 / 112 now.",
      );
    }
  }, [assistant, location, view, requestPhase, refreshPrevious]);

  const startNew = useCallback(() => {
    setView(null);
    setActiveRequestId(null);
    lastNotificationRef.current = null;
    viewIdRef.current = null;
    setAssistant(greet(assistant.lang));
    setThinking(false);
    setRequestPhase("idle");
    setRequestError(null);
    setLocationMessage(null);
    setChatOpen(true);
    void refreshPrevious();
  }, [assistant.lang, refreshPrevious]);

  const onEmergencyHome = useCallback(() => {
    if (view) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setChatOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [view]);

  const locked = view !== null;

  return (
    <PatientShell onEmergencyHome={onEmergencyHome}>
      {view ? (
        <main className="mx-auto max-w-[1560px] space-y-4 px-4 py-5 lg:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3 px-1">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-rose-300">
                {view.status === "HANDED_OVER"
                  ? "Emergency completed"
                  : view.status === "AMBULANCE_UNAVAILABLE"
                    ? "Ambulance unavailable"
                    : "Emergency in progress"}
              </p>
              <h1
                className="mt-1 text-[24px] font-semibold leading-none tracking-[-0.02em] text-white sm:text-[28px]"
                style={{ fontFamily: "var(--font-sora)" }}
              >
                Emergency {view.emergencyId}
              </h1>
              <p className="mt-1.5 text-[11.5px] text-slate-400">
                {view.statusLabel} · requested {new Date(view.createdAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false })} IST ·{" "}
                <span className="text-amber-300/90">simulated dispatch — no real ambulance is sent</span>
              </p>
            </div>
          </div>

          {terminal && (
            <Panel className="flex flex-wrap items-center justify-between gap-3 border-emerald-400/25 p-4">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-300">
                  <CheckCircle2 className="size-4" />
                </span>
                <div>
                  <p className="text-[12.5px] font-semibold text-white">
                    {view.status === "HANDED_OVER"
                      ? "This simulated emergency journey is complete."
                      : "No simulated ambulance is available."}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {view.status === "HANDED_OVER"
                      ? "You can start a new request at any time. Previous requests stay listed on the patient home screen."
                      : "Call 108 for an ambulance or 112 for emergency help. This demo cannot dispatch a real vehicle."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={startNew}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-[12px] font-semibold text-white transition-colors hover:bg-blue-500"
              >
                <RotateCcw className="size-4" /> Start a new emergency request
              </button>
            </Panel>
          )}

          <div className="grid gap-4 xl:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
            <div className="order-2 min-w-0 xl:order-1">
              <AssistantChat
                state={assistant}
                location={location}
                locationBusy={locationBusy}
                onSend={sendMessage}
                onLanguage={changeLanguage}
                onUseMyLocation={useMyLocation}
                onChangeLocation={changeLocation}
                onRequestAmbulance={submitRequest}
                requestPhase={requestPhase}
                requestError={requestError}
                locked={locked}
                thinking={thinking}
                aiMode={aiMode}
              />
            </div>
            <div className="order-1 min-w-0 xl:order-2">
              <TrackingView view={view} />
            </div>
          </div>
        </main>
      ) : chatOpen ? (
        <main className="mx-auto max-w-[760px] space-y-3 px-4 py-5 lg:px-6">
          <button
            type="button"
            onClick={() => setChatOpen(false)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[11.5px] font-medium text-slate-200 transition-colors hover:bg-white/[0.08]"
          >
            <ArrowLeft className="size-3.5" /> Back to patient home
          </button>
          <AssistantChat
            state={assistant}
            location={location}
            locationBusy={locationBusy}
            onSend={sendMessage}
            onLanguage={changeLanguage}
            onUseMyLocation={useMyLocation}
            onChangeLocation={changeLocation}
            onRequestAmbulance={submitRequest}
            requestPhase={requestPhase}
            requestError={requestError}
            locked={false}
            thinking={thinking}
            aiMode={aiMode}
          />
        </main>
      ) : (
        <HomeView
          onStartAssistant={() => setChatOpen(true)}
          location={location}
          locationBusy={locationBusy}
          locationMessage={locationMessage}
          onUseMyLocation={useMyLocation}
          onChangeLocation={changeLocation}
          previous={previous}
          previousLoading={previousLoading}
          onOpenPrevious={(id) => void openRequest(id, false)}
          networkAvailable={networkAvailable}
          hospitalCount={hospitalCount}
        />
      )}

      <footer className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2 px-5 pb-4 pt-1 text-[10.5px] text-slate-500 lg:px-7">
        <p>
          Patient portal · Golden Hour Mumbai Emergency Network · Map data © OpenStreetMap
          contributors, OpenFreeMap
        </p>
        <p>
          Demonstration only — the assistant does not diagnose and dispatch is simulated. In a real
          emergency call 112 or 108.
        </p>
      </footer>
    </PatientShell>
  );
}
