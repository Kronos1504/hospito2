"use client";

import {
  Ambulance,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Info,
  ListChecks,
  Loader2,
  MapPin,
  MessageSquareText,
  PhoneCall,
  ShieldCheck,
  Siren,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Panel, PanelHeader } from "@/components/public/dashboard/primitives";
import { CATEGORY_LABEL, URGENCY_LABEL } from "@/lib/patient/assistant";
import type { PatientRequestListItem } from "@/lib/patient/types";
import { accuracyLabel, formatDateTimeIST } from "@/lib/patient/format";
import { MUMBAI_LANDMARKS, type SharedLocation } from "@/lib/patient/client";
import { URGENCY_TONE, UrgencyPill } from "./emergency-summary-card";

const STEPS = [
  {
    icon: MessageSquareText,
    title: "1 · Describe what is happening",
    body: "Tell the assistant in your own words — for example chest pain, trouble breathing or an accident. It asks one short question at a time.",
  },
  {
    icon: ListChecks,
    title: "2 · Review the emergency summary",
    body: "The assistant classifies the urgency from your answers and prepares a structured summary for the dispatch desk. It never diagnoses.",
  },
  {
    icon: Siren,
    title: "3 · Request an ambulance",
    body: "One tap sends your summary and shared location to the dispatch desk. You do not need to finish every question first.",
  },
  {
    icon: Ambulance,
    title: "4 · Track the ambulance live",
    body: "See the assigned ambulance, live map position, ETA, hospital destination and status updates on one screen.",
  },
];

const HELPLINES = [
  {
    number: "112",
    title: "National emergency number",
    body: "Police, fire and ambulance — works across India, free from any phone.",
  },
  {
    number: "108",
    title: "Ambulance helpline",
    body: "Free emergency ambulance service across Maharashtra.",
  },
];

export function HomeView({
  onStartAssistant,
  location,
  locationBusy,
  locationMessage,
  onUseMyLocation,
  onChangeLocation,
  previous,
  previousLoading,
  onOpenPrevious,
  networkAvailable,
  hospitalCount,
}: {
  onStartAssistant: () => void;
  location: SharedLocation | null;
  locationBusy: boolean;
  locationMessage: string | null;
  onUseMyLocation: () => void;
  onChangeLocation: (loc: SharedLocation) => void;
  previous: PatientRequestListItem[];
  previousLoading: boolean;
  onOpenPrevious: (id: string) => void;
  networkAvailable: boolean;
  hospitalCount: number;
}) {
  const pickLandmark = (label: string) => {
    const l = MUMBAI_LANDMARKS.find((m) => m.label === label);
    if (!l) return;
    onChangeLocation({
      label: `${l.label}, Mumbai`,
      lat: l.lat,
      lon: l.lon,
      accuracyM: null,
      locality: l.label,
      address: null,
      source: "landmark",
      sharedAt: Date.now(),
    });
  };

  return (
    <main className="mx-auto max-w-[1400px] space-y-4 px-4 py-5 lg:px-6">
      <h1 className="sr-only">Golden Hour patient emergency assistance</h1>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_370px]">
        {/* Main welcome + CTA */}
        <div className="space-y-4">
          <Panel className="relative overflow-hidden p-5 sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_120%_at_100%_0%,rgba(225,29,72,0.18),transparent_58%),radial-gradient(70%_90%_at_0%_100%,rgba(37,99,235,0.18),transparent_60%)]"
            />
            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10.5px] font-medium text-slate-300">
                <ShieldCheck className="size-3 text-emerald-400" />
                Patient & family portal · no account needed
              </span>
              <h2
                className="mt-4 max-w-[620px] text-[28px] font-semibold leading-[1.08] tracking-[-0.025em] text-white sm:text-[36px]"
                style={{ fontFamily: "var(--font-sora)" }}
              >
                Emergency help,{" "}
                <span className="bg-[linear-gradient(90deg,#fb7185,#f43f5e)] bg-clip-text text-transparent">
                  one conversation away.
                </span>
              </h2>
              <p className="mt-3 max-w-[560px] text-[13px] leading-relaxed text-slate-300 sm:text-[13.5px]">
                Describe the emergency to the Golden Hour assistant. It collects the essential
                details, flags life-threatening signs, and helps you request an ambulance and track
                it in real time.
              </p>

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={onStartAssistant}
                  className="group inline-flex h-14 items-center justify-center gap-2.5 rounded-2xl bg-[linear-gradient(90deg,#e11d48,#be123c)] px-6 text-[14px] font-bold uppercase tracking-[0.05em] text-white shadow-[0_18px_40px_-14px_rgba(225,29,72,0.95)] transition-all hover:brightness-110 active:scale-[0.99]"
                >
                  <Siren className="size-5" />
                  Emergency Assistance
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </button>
                <a
                  href="tel:108"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/10 px-5 text-[12.5px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/20"
                >
                  <PhoneCall className="size-4" /> Call ambulance 108 now
                </a>
              </div>

              <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2.5 text-[11px] leading-relaxed text-amber-200">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  <strong className="font-semibold">Demonstration mode.</strong> The assistant writes
                  its replies with an AI model (Groq) behind a rule-based safety check, and the
                  dispatch service is simulated — no real ambulance is sent. If this is a real
                  emergency, call 112 or 108 now.
                </span>
              </p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              icon={<Bot className="size-4" />}
              title="How the emergency assistant works"
              subtitle="One short question at a time — never a long questionnaire before help"
            />
            <div className="grid gap-3 border-t border-white/[0.05] p-4 sm:grid-cols-2 sm:p-5">
              {STEPS.map((s) => (
                <div
                  key={s.title}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5"
                >
                  <span className="grid size-9 place-items-center rounded-xl border border-blue-400/25 bg-blue-500/15 text-blue-300">
                    <s.icon className="size-[18px]" />
                  </span>
                  <p className="mt-2.5 text-[12.5px] font-semibold text-white">{s.title}</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">{s.body}</p>
                </div>
              ))}
            </div>
            <div className="grid gap-2 border-t border-white/[0.05] px-4 py-3.5 text-[11px] leading-relaxed text-slate-400 sm:grid-cols-3 sm:px-5">
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
                Asks one short question at a time and accepts &ldquo;Not sure&rdquo;.
              </p>
              <p className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-400" />
                Never diagnoses, never suggests medicine, never says you are safe.
              </p>
              <p className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-blue-400" />
                English now, with Hindi and Marathi reply support built in.
              </p>
            </div>
          </Panel>
        </div>

        {/* Side column */}
        <div className="space-y-4">
          {/* Location sharing */}
          <Panel>
            <PanelHeader
              icon={<MapPin className="size-4" />}
              title="Location sharing"
              subtitle={location ? "Location shared for your emergency request" : "Not shared yet"}
              action={
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold",
                    location
                      ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                      : "border-white/10 bg-white/[0.04] text-slate-300",
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", location ? "bg-emerald-400" : "bg-slate-500")} />
                  {location ? "Shared" : "Off"}
                </span>
              }
            />
            <div className="space-y-2.5 border-t border-white/[0.05] p-4">
              {location ? (
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
                  <p className="text-[12.5px] font-medium text-white">{location.label}</p>
                  <p className="mt-0.5 text-[10.5px] text-slate-400">{accuracyLabel(location.accuracyM)}</p>
                  {location.address && (
                    <p className="mt-0.5 text-[10.5px] leading-snug text-slate-400">{location.address}</p>
                  )}
                  <p className="mt-1.5 text-[9.5px] text-slate-500">
                    Shared {formatDateTimeIST(location.sharedAt)} ·{" "}
                    {location.source === "gps" ? "device GPS" : "chosen area (demo)"}
                  </p>
                </div>
              ) : (
                <p className="text-[11.5px] leading-relaxed text-slate-400">
                  Share your location when you start the emergency chat. It is used only for this
                  emergency request and is not shown publicly.
                </p>
              )}
              <button
                type="button"
                onClick={onUseMyLocation}
                disabled={locationBusy}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 text-[11.5px] font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
              >
                {locationBusy ? <Loader2 className="size-3.5 animate-spin" /> : <MapPin className="size-3.5" />}
                {location ? "Refresh my location" : "Use my current location"}
              </button>
              <div>
                <label htmlFor="home-landmark" className="text-[10px] font-medium text-slate-400">
                  Or choose a Mumbai area (demo fallback)
                </label>
                <select
                  id="home-landmark"
                  value={location?.source === "landmark" ? (location.locality ?? "") : ""}
                  onChange={(e) => pickLandmark(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-white/10 bg-[#081a33] px-2.5 text-[11.5px] text-slate-200 outline-none focus:border-blue-400/60"
                >
                  <option value="">Select an area…</option>
                  {MUMBAI_LANDMARKS.map((l) => (
                    <option key={l.label} value={l.label}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
              {locationMessage && (
                <p role="status" className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-2.5 py-2 text-[10.5px] leading-snug text-amber-200">
                  {locationMessage}
                </p>
              )}
              <p className="text-[9.5px] leading-relaxed text-slate-500">
                Location is only sent when you request an ambulance. It is not stored in this
                browser beyond the active request.
              </p>
            </div>
          </Panel>

          {/* Helplines */}
          <Panel>
            <PanelHeader
              icon={<PhoneCall className="size-4" />}
              title="Emergency helplines"
              subtitle="India · free from any phone"
            />
            <div className="space-y-2 border-t border-white/[0.05] p-4">
              {HELPLINES.map((h) => (
                <div
                  key={h.number}
                  className="flex items-center gap-3 rounded-xl border border-rose-400/25 bg-rose-500/[0.07] p-3"
                >
                  <a
                    href={`tel:${h.number}`}
                    className="grid h-11 w-[64px] shrink-0 place-items-center rounded-lg bg-[linear-gradient(160deg,#f43f5e,#be123c)] text-[17px] font-bold text-white shadow-[0_10px_20px_-10px_rgba(225,29,72,0.9)] transition-transform hover:scale-105 tnum"
                    aria-label={`Call ${h.number} — ${h.title}`}
                  >
                    {h.number}
                  </a>
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-white">{h.title}</p>
                    <p className="text-[10.5px] leading-snug text-slate-400">{h.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          {/* Previous requests */}
          <Panel>
            <PanelHeader
              icon={<Clock className="size-4" />}
              title="Previous emergency requests"
              subtitle="From this device only"
            />
            <div className="border-t border-white/[0.05] p-3.5">
              {previousLoading ? (
                <p className="px-1 py-2 text-[11.5px] text-slate-400">Loading previous requests…</p>
              ) : previous.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11.5px] text-slate-400">
                  No emergency requests from this device yet.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {previous.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onOpenPrevious(r.id)}
                        className="flex w-full items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
                      >
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ background: URGENCY_TONE[r.urgency].fg }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11.5px] font-semibold text-slate-100">
                            {r.emergencyId} · {CATEGORY_LABEL[r.category].en}
                          </span>
                          <span className="block truncate text-[10px] text-slate-400">
                            {formatDateTimeIST(r.createdAt)} · {r.locationLabel}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <UrgencyPill urgency={r.urgency} className="!px-2 !py-0.5 !text-[9.5px]" />
                          <span className="mt-0.5 block text-[9.5px] text-slate-400">{r.statusLabel}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 px-1 text-[9.5px] text-slate-500">
                Status labels: {Object.values(URGENCY_LABEL).map((v) => v.en).join(" · ")}. Previous
                requests are simulated demo records and expire after 24 hours.
              </p>
            </div>
          </Panel>

          <div className="flex items-start gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 text-[10.5px] leading-relaxed text-slate-400">
            <Info className="mt-0.5 size-3.5 shrink-0 text-blue-400" />
            <span>
              {networkAvailable
                ? `Connected to the Golden Hour network snapshot (${hospitalCount} hospitals, simulated capacity).`
                : "The network snapshot is unavailable right now. The assistant still works, and ambulance availability is reported honestly."}{" "}
              This patient portal does not replace the public dashboard, hospital portal or ambulance
              portal.
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
