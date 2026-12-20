"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Loader2,
  MapPin,
  PhoneCall,
  Send,
  ShieldCheck,
  Siren,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  LANGUAGES,
  quickRepliesFor,
  type Lang,
} from "@/lib/patient/assistant";
import type { AssistantState, ConversationLanguage } from "@/lib/patient/types";
import { accuracyLabel, formatClockLocal } from "@/lib/patient/format";
import { MUMBAI_LANDMARKS, type SharedLocation } from "@/lib/patient/client";
import { EmergencySummaryCard } from "./emergency-summary-card";

const STARTERS = [
  "My father is having severe chest pain and difficulty breathing",
  "Someone is bleeding heavily after an accident",
  "A person has collapsed and is not responding",
  "A pregnant woman has severe pain",
];

export type RequestPhase = "idle" | "submitting" | "done" | "error";

export function AssistantChat({
  state,
  location,
  locationBusy,
  onSend,
  onLanguage,
  onUseMyLocation,
  onChangeLocation,
  onRequestAmbulance,
  requestPhase,
  requestError,
  locked,
  thinking,
  aiMode,
}: {
  state: AssistantState;
  location: SharedLocation | null;
  locationBusy: boolean;
  onSend: (text: string) => void;
  onLanguage: (lang: ConversationLanguage) => void;
  onUseMyLocation: () => void;
  onChangeLocation: (loc: SharedLocation) => void;
  onRequestAmbulance: () => void;
  requestPhase: RequestPhase;
  requestError: string | null;
  locked: boolean;
  thinking: boolean;
  aiMode: "ai" | "rules" | "unknown";
}) {
  const [draft, setDraft] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lang: Lang = state.lang;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [state.messages.length, state.summary, state.pending, location, pickerOpen, thinking]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || locked || thinking) return;
    onSend(text);
    setDraft("");
    inputRef.current?.focus();
  };

  const quick = state.stage === "intake" && state.pending ? quickRepliesFor(state.pending, lang) : [];
  const showStarters = state.stage === "greeting" && !locked;
  const showSummary =
    state.summary !== null && (state.stage === "summary" || state.summary !== null) && !locked;
  const showEarlyEscalationCta = state.escalation && !state.summary && !locked;

  return (
    <section
      aria-label="Emergency assistant conversation"
      className="flex min-h-[560px] flex-col overflow-hidden rounded-2xl border border-[#1c3a63]/60 bg-[linear-gradient(180deg,rgba(14,34,64,0.82)_0%,rgba(9,23,46,0.92)_100%)] shadow-[0_18px_40px_-24px_rgba(0,0,0,0.8)] backdrop-blur-sm xl:h-[calc(100vh-108px)] xl:min-h-[640px]"
    >
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full border border-blue-400/30 bg-[linear-gradient(160deg,#2563eb,#1d4ed8)] text-white shadow-[0_0_0_4px_rgba(59,130,246,0.14)]">
          <Bot className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[14px] font-semibold leading-tight text-white" style={{ fontFamily: "var(--font-sora)" }}>
            Golden Hour Assistant
          </h2>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">Your Emergency Care Companion</p>
        </div>
        <label className="sr-only" htmlFor="assistant-language">
          Assistant language
        </label>
        <select
          id="assistant-language"
          value={lang}
          onChange={(e) => onLanguage(e.target.value as ConversationLanguage)}
          disabled={locked}
          className="h-8 rounded-lg border border-white/10 bg-[#0a1c38] px-2 text-[11px] font-medium text-slate-200 outline-none focus:border-blue-400/60 disabled:opacity-50"
        >
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
        <span
          title="Patient conversations stay private to this request. AI replies come from a server-side Groq model with a rule-based safety check; the API key is never sent to the browser."
          className={cn(
            "hidden items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-semibold sm:inline-flex",
            aiMode === "ai"
              ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
              : aiMode === "rules"
                ? "border-amber-400/25 bg-amber-400/10 text-amber-300"
                : "border-emerald-400/25 bg-emerald-500/10 text-emerald-300",
          )}
        >
          <ShieldCheck className="size-3" />
          {aiMode === "ai" ? "AI · Groq" : aiMode === "rules" ? "Rules mode" : "Private"}
        </span>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="gh-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto px-3.5 py-4 sm:px-4">
        {state.messages.map((m) => {
          if (m.role === "assistant") {
            return (
              <div key={m.id} className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-blue-400/30 bg-[#14305a] text-blue-300">
                  <Bot className="size-4" />
                </span>
                <div className="max-w-[86%] rounded-2xl rounded-tl-md border border-white/[0.07] bg-[#0d2344]/90 px-3.5 py-2.5">
                  <p className="text-[12.5px] leading-relaxed text-slate-100">{m.text}</p>
                  <p className="mt-1 text-[9.5px] text-slate-500">{formatClockLocal(m.at)}</p>
                </div>
              </div>
            );
          }
          return (
            <div key={m.id} className="flex items-start justify-end gap-2.5">
              <div className="max-w-[86%] rounded-2xl rounded-tr-md bg-[linear-gradient(160deg,#2563eb,#1d4ed8)] px-3.5 py-2.5 shadow-[0_10px_24px_-12px_rgba(37,99,235,0.8)]">
                <p className="text-[12.5px] leading-relaxed text-white">{m.text}</p>
                <p className="mt-1 text-right text-[9.5px] text-blue-200/80">{formatClockLocal(m.at)}</p>
              </div>
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-slate-300">
                <User className="size-4" />
              </span>
            </div>
          );
        })}

        {/* Typing indicator while the AI reply is being generated */}
        {thinking && (
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-blue-400/30 bg-[#14305a] text-blue-300">
              <Bot className="size-4" />
            </span>
            <div className="rounded-2xl rounded-tl-md border border-white/[0.07] bg-[#0d2344]/90 px-3.5 py-2.5">
              <p className="flex items-center gap-2 text-[11.5px] text-slate-300">
                <Loader2 className="size-3.5 animate-spin text-blue-300" />
                Assistant is typing…
              </p>
            </div>
          </div>
        )}

        {/* Starter suggestions */}
        {showStarters && (
          <div className="pl-9">
            <p className="text-[10.5px] text-slate-400">Try one of these, or type your own words:</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={thinking}
                  onClick={() => send(s)}
                  className="rounded-full border border-blue-400/25 bg-blue-500/10 px-3 py-1.5 text-left text-[11px] font-medium text-blue-100 transition-colors hover:bg-blue-500/20"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Escalation banner */}
        {state.escalation && !locked && (
          <div role="alert" className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-3">
            <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-rose-200">
              <Siren className="size-3.5" /> Emergency escalation active
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-rose-100/85">
              The assistant has flagged this as a possible life-threatening emergency. Do not wait for
              the chat. Call <a className="font-semibold underline" href="tel:112">112</a> or{" "}
              <a className="font-semibold underline" href="tel:108">108</a> now if you can.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <a
                href="tel:112"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-500 px-3 text-[11.5px] font-semibold text-white hover:bg-rose-400"
              >
                <PhoneCall className="size-3.5" /> Call 112
              </a>
              <a
                href="tel:108"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 text-[11.5px] font-semibold text-rose-100 hover:bg-rose-500/25"
              >
                <PhoneCall className="size-3.5" /> Ambulance 108
              </a>
            </div>
          </div>
        )}

        {/* Quick replies */}
        {quick.length > 0 && !locked && (
          <div className="flex flex-wrap gap-1.5 pl-9">
            {quick.map((q) => (
              <button
                key={q}
                type="button"
                disabled={thinking}
                onClick={() => send(q)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors",
                  q.length > 14
                    ? "border-blue-400/25 bg-blue-500/10 text-blue-100 hover:bg-blue-500/20"
                    : "border-blue-400/40 bg-blue-500/15 text-blue-100 hover:bg-blue-500/30",
                )}
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Early escalation CTA (before summary exists) */}
        {showEarlyEscalationCta && (
          <div className="pl-9">
            <button
              type="button"
              onClick={onRequestAmbulance}
              disabled={requestPhase === "submitting"}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[linear-gradient(90deg,#e11d48,#be123c)] px-4 text-[12px] font-bold uppercase tracking-[0.05em] text-white shadow-[0_12px_28px_-12px_rgba(225,29,72,0.9)] transition-transform hover:scale-[1.02] disabled:opacity-60"
            >
              {requestPhase === "submitting" ? <Loader2 className="size-4 animate-spin" /> : <Siren className="size-4" />}
              Request ambulance now
            </button>
            <p className="mt-1.5 text-[10px] text-slate-500">
              Skips remaining questions. You can still answer them later.
            </p>
          </div>
        )}

        {/* Summary + confirmation */}
        {showSummary && state.summary && (
          <div className="space-y-3 pl-0 sm:pl-9">
            <EmergencySummaryCard summary={state.summary} lang={lang} />

            {/* Location confirmation */}
            <div className="rounded-xl border border-[#1c3a63]/70 bg-[#081a33]/80 p-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-500/15 text-blue-300">
                  <MapPin className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-slate-400">
                    Patient location
                  </p>
                  {location ? (
                    <>
                      <p className="truncate text-[12.5px] font-medium text-slate-100">
                        {location.label}
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        {accuracyLabel(location.accuracyM)}
                        {location.address ? ` · ${location.address}` : ""}
                      </p>
                    </>
                  ) : (
                    <p className="text-[11.5px] text-amber-200">
                      Location not shared yet. Share it so the dispatcher can find you.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onUseMyLocation}
                  disabled={locationBusy}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-[11.5px] font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                >
                  {locationBusy ? <Loader2 className="size-3.5 animate-spin" /> : <MapPin className="size-3.5" />}
                  {location ? "Refresh" : "Use my location"}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setPickerOpen((v) => !v)}
                className="mt-2 text-[11px] font-semibold text-blue-400 hover:text-blue-300"
              >
                {pickerOpen ? "Hide area list" : "Location denied or testing? Choose a Mumbai area instead"}
              </button>
              {pickerOpen && (
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {MUMBAI_LANDMARKS.map((l) => (
                    <button
                      key={l.label}
                      type="button"
                      onClick={() => {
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
                        setPickerOpen(false);
                      }}
                      className={cn(
                        "rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors",
                        location?.source === "landmark" && location.locality === l.label
                          ? "border-blue-400/60 bg-blue-500/20 text-white"
                          : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]",
                      )}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {requestError && (
              <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11.5px] text-rose-200">
                {requestError}
              </p>
            )}

            <button
              type="button"
              onClick={onRequestAmbulance}
              disabled={requestPhase === "submitting"}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(90deg,#e11d48,#be123c)] px-5 text-[13px] font-bold uppercase tracking-[0.06em] text-white shadow-[0_14px_32px_-14px_rgba(225,29,72,0.95)] transition-all hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
            >
              {requestPhase === "submitting" ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Submitting request…
                </>
              ) : (
                <>
                  <Siren className="size-4" /> Request Ambulance
                </>
              )}
            </button>
            {!location && (
              <p className="text-center text-[10.5px] text-amber-200/90">
                Tip: share your location above so the simulated ambulance can find you.
              </p>
            )}
            <p className="text-[10px] leading-relaxed text-slate-500">
              This demo uses a simulated dispatch service. No real ambulance is sent. For a real
              emergency, call <a className="font-semibold text-rose-300 underline" href="tel:112">112</a> or{" "}
              <a className="font-semibold text-rose-300 underline" href="tel:108">108</a> now.
            </p>
          </div>
        )}

        {locked && (
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
              <CheckCircle2 className="size-4" />
            </span>
            <div className="max-w-[86%] rounded-2xl rounded-tl-md border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5">
              <p className="text-[12.5px] leading-relaxed text-emerald-100">
                Your emergency request has been submitted. I will keep you updated here and in the
                tracking panel. Please stay at your location if it is safe to do so.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-white/[0.07] px-3.5 py-3 sm:px-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="assistant-input" className="sr-only">
            Type your message
          </label>
          <input
            id="assistant-input"
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={locked || requestPhase === "submitting"}
            autoComplete="off"
            placeholder={
              locked
                ? "Ambulance requested — live updates are in the tracking panel"
                : state.pending
                  ? "Type your answer…"
                  : "Type your message…"
            }
            className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#081a33] px-3.5 text-[12.5px] text-slate-100 placeholder:text-slate-500 focus:border-blue-400/60 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={locked || thinking || !draft.trim() || requestPhase === "submitting"}
            aria-label="Send message"
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-[linear-gradient(160deg,#3b82f6,#1d4ed8)] text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.9)] transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Send className="size-4" />
          </button>
        </form>
        <p className="mt-2 text-center text-[9.5px] leading-snug text-slate-500">
          Golden Hour Assistant does not diagnose or prescribe. A human dispatcher and medical team
          decide care. For a real emergency call 112 or 108.
        </p>
      </div>
    </section>
  );
}
