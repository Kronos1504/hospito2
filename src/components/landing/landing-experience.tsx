"use client";

import Link from "next/link";
import { ArrowRight, ArrowUp, Ambulance, Bell, Building2, Check, Clock, EyeOff, Heart, Lock, MapPin, Route, SearchX, Siren, Stethoscope, Tag, UserCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CityStrip } from "@/components/landing/city-strip";
import { HospitalTicker } from "@/components/landing/hospital-ticker";
import { NetworkMap } from "@/components/landing/network-map";
import { RouteSketch } from "@/components/landing/route-sketch";
import { SafetySeal } from "@/components/landing/safety-seal";
import { StoryScene } from "@/components/landing/story-scene";

const DECISIONS = [
  { icon: Siren, title: "Capture once", body: "One structured case record carries location, category and confirmed requirements through every step." },
  { icon: Building2, title: "Check capability, not distance", body: "Each hospital is assessed against this patient's requirements, using the freshest available report." },
  { icon: Ambulance, title: "Assign the right vehicle", body: "Vehicle category, crew and current status decide who responds, not just who is closest." },
  { icon: Route, title: "Route with the city in mind", body: "Road-network ETAs plus reported hazards. Uncertain data is labelled, never smoothed over." },
  { icon: Bell, title: "Pre-alert the receiving team", body: "The hospital sees the case, the required facilities and the ETA before the ambulance arrives." },
  { icon: Clock, title: "Keep one timeline", body: "Every action is timestamped and attributed, so the handoff has no gaps and no disputes." },
];

const PRINCIPLES = [
  { icon: Stethoscope, title: "No autonomous diagnosis", body: "Clinical categories and requirements are entered or confirmed by authorised personnel." },
  { icon: SearchX, title: "Unknown is not available", body: "A hospital with unreported capacity is never ranked as suitable." },
  { icon: UserCheck, title: "Human approval", body: "A dispatcher approves the destination and any significant route change." },
  { icon: EyeOff, title: "Minimum necessary data", body: "Patient identity is separated and visible only to those with an operational reason." },
  { icon: Lock, title: "Server-side permissions", body: "Every Convex function checks roles and writes an audit trail — access is never left to frontend guards." },
  { icon: Tag, title: "Honest provenance", body: "Every capacity value carries a REAL / SIMULATED / MANUAL / UNKNOWN label." },
];

export function LandingExperience({ trafficAware = false }: { trafficAware?: boolean }) {
  return (
    <div className="gh-grain bg-[var(--color-canvas)]">
      {/* Nav */}
      <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4">
        <nav className="mx-auto flex max-w-6xl items-center gap-3 rounded-full border border-[var(--color-hairline)] bg-[var(--color-card-primary)]/90 px-3 py-2 shadow-[var(--shadow-card)] backdrop-blur-md sm:px-4 sm:py-2.5">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-xl bg-[var(--color-plum)] text-white">
              <Siren className="size-4" strokeWidth={2.2} />
            </span>
            <span className="whitespace-nowrap text-[14px] font-semibold tracking-[-0.01em] text-[var(--color-plum)]">Hospito</span>
          </Link>
          <div className="ml-4 hidden items-center gap-5 lg:flex">
            {[
              ["How it works", "#how"],
              ["Hospital network", "#network"],
              ["Routing", "#routing"],
              ["Safety", "#safety"],
            ].map(([label, href]) => (
              <a key={href} href={href} className="whitespace-nowrap text-[13px] font-medium text-[var(--color-plum-600)] hover:text-[var(--color-plum)]">
                {label}
              </a>
            ))}
            <Link
              href="/public"
              className="whitespace-nowrap text-[13px] font-medium text-[var(--color-plum-600)] hover:text-[var(--color-plum)]"
            >
              Public view
            </Link>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/login"
              className="hidden h-9 items-center rounded-full px-4 text-[13px] font-medium text-[var(--color-plum)] hover:bg-[var(--color-lavender-soft)] sm:inline-flex"
            >
              Sign in
            </Link>
            <Link
              href="/login"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--color-plum)] px-3 text-[13px] font-semibold text-white hover:bg-[var(--color-plum-800)] sm:px-4"
            >
              <span className="sm:hidden">Sign in</span>
              <span className="hidden sm:inline">Access command center</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </nav>
      </header>

      {/* Scroll-driven 3D story */}
      <StoryScene />

      {/* Below-the-fold content sits above the fixed 3D canvas */}
      <div className="relative z-40 bg-[var(--color-canvas)]">
      {/* How it works */}
      <section id="how" className="relative scroll-mt-28 overflow-hidden border-t border-[var(--color-hairline)]">
        <div aria-hidden className="gh-dots pointer-events-none absolute inset-0" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-5 py-20 md:py-28 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <h2 className="max-w-md text-balance text-h1 text-[var(--color-plum)]">
              Six decisions, made in the right order.
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[var(--color-plum-600)]">
              One structured case record travels with the patient. Every step reads the same record and hands it on — no
              re-keying, no radio relay.
            </p>
            <div className="mt-8 inline-flex items-center gap-3 rounded-full border border-[var(--color-hairline)] bg-[var(--color-card-primary)] px-4 py-2 shadow-[var(--shadow-card)]">
              <span className="relative flex size-2.5 shrink-0">
                <span className="gh-node-ring absolute inline-flex size-full rounded-full bg-[var(--color-orange)]" />
                <span className="relative inline-flex size-2.5 rounded-full bg-[var(--color-orange)]" />
              </span>
              <span className="text-[12px] font-medium text-[var(--color-plum-600)]">
                The case record is the single source of truth
              </span>
            </div>
          </div>

          <ol className="relative">
            <span aria-hidden className="absolute bottom-6 left-5 top-6 border-l border-dashed border-[var(--color-plum)]/20" />
            <span aria-hidden data-route-fill className="absolute bottom-6 left-5 top-6 w-px bg-[var(--color-orange)]" />
            {DECISIONS.map((d, i) => {
              const Icon = d.icon;
              return (
                <li key={d.title} className="group relative flex gap-5">
                  <span className="relative z-10 mt-1 grid size-10 shrink-0 place-items-center rounded-full border border-[var(--color-hairline)] bg-[var(--color-card-primary)] text-[var(--color-plum)] shadow-[var(--shadow-card)] transition-colors duration-300 group-hover:border-[var(--color-plum)] group-hover:bg-[var(--color-plum)] group-hover:text-white">
                    <Icon className="size-[18px]" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0 flex-1 border-b border-[var(--color-hairline)] pb-7 pt-2 group-last:border-b-0 group-last:pb-0">
                    <div className="flex items-baseline gap-3">
                      <span className="text-[11px] font-semibold tabular-nums tracking-[0.08em] text-[var(--color-orange-deep)]">
                        0{i + 1}
                      </span>
                      <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--color-plum)]">{d.title}</h3>
                    </div>
                    <p className="mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-[var(--color-plum-600)]">{d.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Network */}
      <section id="network" className="scroll-mt-28 overflow-hidden bg-[var(--color-orange-deep)]">
        <div className="mx-auto max-w-6xl px-5 pb-14 pt-20 md:pb-20 md:pt-28">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-16">
            <div>
              <h2 className="max-w-lg text-balance text-h1 text-white">
                Real Mumbai hospitals. Honest data about what they can do.
              </h2>
              <p className="mt-4 max-w-md text-[14.5px] leading-relaxed text-white/95">
                115 BMC hospitals across 24 wards, plus 43 in Thane and Navi Mumbai, with names and coordinates from
                OpenStreetMap. Capacity data in this demonstration is simulated and labelled on every screen — never
                presented as a live hospital integration.
              </p>
              <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                {[
                  ["158", "hospitals"],
                  ["24", "BMC wards"],
                  ["18", "ambulances"],
                  ["6", "categories"],
                ].map(([n, label]) => (
                  <div key={label} className="border-t border-white/30 pt-3">
                    <p className="text-[26px] font-semibold leading-none tracking-[-0.03em] text-white tabular-nums">{n}</p>
                    <p className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.07em] text-white/95">{label}</p>
                  </div>
                ))}
              </div>
            </div>
            <div data-reveal>
              <NetworkMap />
            </div>
          </div>
          <p className="mt-10 flex items-center gap-2 text-[11px] text-white/95">
            <MapPin className="size-3.5" /> Geography © OpenStreetMap contributors (ODbL) · snapshot 2026-12-11
          </p>
        </div>
        <HospitalTicker />
      </section>

      {/* Routing */}
      <section id="routing" className="scroll-mt-28">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:items-start lg:gap-16">
          <div>
            <h2 className="max-w-md text-balance text-h1 text-[var(--color-plum)]">What we know, and what we don&apos;t.</h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[var(--color-plum-600)]">
              {trafficAware
                ? "ETAs come from the road network with live traffic (TomTom or Mapbox). Congestion is measured, not invented."
                : "ETAs come from the OSRM road network. That is real routing, but it is not live traffic. No traffic provider is configured, so the product says so instead of inventing congestion numbers."}
            </p>
            <div className="mt-8 max-w-md space-y-4">
              {[
                [
                  "Real",
                  `Road geometry, hospital locations, ward boundaries, address search${
                    trafficAware ? ", live traffic-aware ETAs" : ""
                  }`,
                  "bg-[var(--color-warning)]",
                ],
                ["Simulated", "Hospital capacity, specialist rosters, ambulance positions", "bg-[var(--color-limited)]"],
                [
                  "Not configured",
                  trafficAware
                    ? "SMS/email delivery, hospital system integration"
                    : "Live traffic, SMS/email delivery, hospital system integration",
                  "bg-[var(--color-unavailable)]",
                ],
              ].map(([label, body, dot]) => (
                <div key={label} className="grid grid-cols-[112px_1fr] items-baseline gap-4 border-t border-[var(--color-hairline)] pt-3">
                  <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum)]">
                    <span className={cn("size-1.5 shrink-0 rounded-full", dot)} />
                    {label}
                  </p>
                  <p className="text-[13px] leading-relaxed text-[var(--color-plum-600)]">{body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative" data-reveal>
            <div className="overflow-hidden rounded-[28px] border border-[var(--color-hairline)] bg-[var(--color-card-primary)] shadow-[var(--shadow-card)]">
              <div className="border-b border-[var(--color-hairline)] bg-[var(--color-canvas)] px-2 pt-2">
                <RouteSketch />
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[13px] font-semibold text-[var(--color-plum)]">Route decision, explained</p>
                  <span className="rounded-full bg-[var(--color-orange-soft)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--color-orange-deep)]">
                    Not live traffic
                  </span>
                </div>
                <div className="mt-4">
                  {[
                    { label: "Fastest route", value: "14 min", note: "Via Western Express Highway", ok: true },
                    { label: "Alternative", value: "17 min", note: "Avoids reported waterlogging at Hindmata", ok: true },
                    { label: "Blocked", value: "—", note: "Road closure reported 12 min ago", ok: false },
                  ].map((r) => (
                    <div key={r.label} className="flex items-center gap-3 border-t border-[var(--color-hairline)] py-3 first:border-t-0 first:pt-0 last:pb-0">
                      <span
                        className={cn(
                          "grid size-7 shrink-0 place-items-center rounded-full",
                          r.ok
                            ? "bg-[var(--color-ready-soft)] text-[var(--color-warning)]"
                            : "bg-[var(--color-unavailable-soft)] text-[var(--color-unavailable)]",
                        )}
                      >
                        {r.ok ? <Check className="size-3.5" strokeWidth={2.4} /> : <X className="size-3.5" strokeWidth={2.4} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-[var(--color-plum)]">{r.label}</p>
                        <p className="text-[11.5px] leading-snug text-[var(--color-plum-600)]">{r.note}</p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 text-[15px] font-semibold tabular-nums",
                          r.ok ? "text-[var(--color-plum)]" : "text-[var(--color-unavailable)] line-through",
                        )}
                      >
                        {r.value}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-4 border-t border-[var(--color-hairline)] pt-3 text-[10.5px] leading-relaxed text-[var(--color-plum-600)]">
                  Illustrative of the decision model. In the product, every number is computed from the live case record.
                </p>
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <span className="-rotate-2 rounded-2xl bg-[var(--color-plum)] px-3 py-2 text-[10.5px] font-medium text-white shadow-[var(--shadow-raised)]">
                A human confirms every change
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Safety */}
      <section id="safety" className="scroll-mt-28 bg-[var(--color-lavender)]">
        <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div>
              <h2 className="max-w-sm text-balance text-h1 text-[var(--color-plum)]">
                The system supports decisions. It does not make them.
              </h2>
              <p className="mt-4 max-w-sm text-[14.5px] leading-relaxed text-[var(--color-plum-600)]">
                Human approval, minimum necessary data and honest provenance are built into the workflow — not bolted on.
              </p>
              <p className="mt-8 flex items-center gap-2 text-[12px] font-medium text-[var(--color-plum-600)]">
                <Heart className="size-3.5 text-[var(--color-orange)]" />
                If the data isn&apos;t there, the system asks. It never guesses.
              </p>
              <div className="mt-8">
                <SafetySeal />
              </div>
            </div>
            <div className="relative" data-reveal>
              <div className="overflow-hidden rounded-[28px] bg-[var(--color-hairline)] shadow-[var(--shadow-card)]">
                <div className="grid gap-px sm:grid-cols-2">
                  {PRINCIPLES.map(({ icon: Icon, title, body }) => (
                    <div key={title} className="bg-[var(--color-card-primary)] p-5">
                      <span className="grid size-6 place-items-center rounded-full bg-[var(--color-ready-soft)] text-[var(--color-warning)]">
                        <Icon className="size-3.5" strokeWidth={2} />
                      </span>
                      <p className="mt-3 text-[14px] font-semibold tracking-[-0.01em] text-[var(--color-plum)]">{title}</p>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--color-plum-600)]">{body}</p>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 bg-[var(--color-card-primary)] px-5 py-4 sm:col-span-2">
                    <Lock className="size-3.5 shrink-0 text-[var(--color-plum-600)]" />
                    <p className="text-[11px] leading-relaxed text-[var(--color-plum-600)]">
                      Enforced inside every Convex function with role checks and audit logs.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Impact & SDG alignment */}
      <section id="impact" className="scroll-mt-28 border-t border-[var(--color-hairline)] bg-[var(--color-canvas)]">
        <div className="mx-auto max-w-6xl px-5 py-20 md:py-24">
          <div data-reveal className="max-w-2xl">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--color-orange)]">
              Impact &amp; the UN Sustainable Development Goals
            </p>
            <h2 className="text-balance text-[clamp(26px,3.5vw,40px)] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--color-plum)]">
              A golden hour that works for the whole city.
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-[var(--color-plum-600)]">
              Hospito is built for one measurable outcome: get the right patient to the right prepared hospital,
              faster. The platform reports its own timings — time from case creation to destination approval,
              pre-alert acknowledgement time and handover time — so progress is measured, not claimed.
            </p>
          </div>
          <div data-reveal className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                sdg: "SDG 3",
                title: "Good health and well-being",
                body: "Shorter time to definitive care: readiness-based hospital choice, pre-alert before arrival and a handoff record on arrival.",
              },
              {
                sdg: "SDG 9",
                title: "Industry, innovation and infrastructure",
                body: "An open, explainable routing and matching layer that works with public road data, optional live traffic and a stated degradation path.",
              },
              {
                sdg: "SDG 11",
                title: "Sustainable cities and communities",
                body: "Resilient emergency response for Mumbai: hazard-aware routing around waterlogging and closures, plus coverage for the Thane and Navi Mumbai belt.",
              },
              {
                sdg: "SDG 17",
                title: "Partnerships for the goals",
                body: "Shared incident view and coordination requests for 108, private operators, BMC and the traffic police — one place where agencies see the same picture.",
              },
            ].map((item) => (
              <div
                key={item.sdg}
                className="rounded-[var(--radius-card)] border border-[var(--color-hairline)] bg-[var(--color-card-primary)] p-5"
              >
                <span className="inline-flex rounded-full bg-[var(--color-orange)]/10 px-2.5 py-1 text-[10.5px] font-bold tracking-[0.06em] text-[var(--color-orange-tint)]">
                  {item.sdg}
                </span>
                <h3 className="mt-3 text-[14.5px] font-semibold leading-snug text-[var(--color-plum)]">{item.title}</h3>
                <p className="mt-2 text-[12px] leading-relaxed text-[var(--color-plum-600)]">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-5 py-20 md:py-28">
        <div data-reveal className="relative overflow-hidden rounded-[32px] bg-[var(--color-plum)] px-6 py-14 text-center md:px-14 md:py-20">
          <span aria-hidden className="pointer-events-none absolute -left-10 top-1/2 size-44 -translate-y-1/2 rounded-full border border-white/10" />
          <span aria-hidden className="pointer-events-none absolute -right-14 -top-14 size-56 rounded-full border border-white/10" />
          <span aria-hidden className="pointer-events-none absolute -bottom-20 -left-16 size-56 rounded-full bg-[var(--color-plum-800)]/60 blur-2xl" />
          <Siren
            aria-hidden
            strokeWidth={0.9}
            className="pointer-events-none absolute -right-8 top-1/2 hidden size-72 -translate-y-1/2 text-white/[0.06] lg:block"
          />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl text-balance text-[clamp(28px,4vw,46px)] font-semibold leading-[1.06] tracking-[-0.03em] text-white">
              Every minute deserves a better decision.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-[14px] leading-relaxed text-white/80">
              Enter the emergency network and see the full workflow: intake, matching, dispatch, pre-alert and handoff.
            </p>
            <Link
              href="/login"
              className="group mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-[var(--color-card-primary)] px-7 text-[14px] font-semibold text-[var(--color-plum)] transition-transform hover:-translate-y-0.5"
            >
              Enter the emergency network
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">
              OpenStreetMap geography · Simulated capacity · Human approval
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--color-hairline)]">
        <CityStrip />
        <div className="mx-auto grid max-w-6xl gap-6 px-5 pb-8 pt-2 md:grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center lg:gap-8">
          <div>
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-lg bg-[var(--color-plum)] text-white">
                <Siren className="size-3.5" strokeWidth={2.2} />
              </span>
              <span className="text-[13px] font-semibold text-[var(--color-plum)]">Hospito · Mumbai</span>
            </div>
            <p className="mt-1.5 pl-9 font-mono text-[10px] tracking-[0.06em] text-[var(--color-plum-600)]">
              19.0760° N · 72.8777° E
            </p>
          </div>
          <p className="max-w-xl text-[11px] leading-relaxed text-[var(--color-plum-600)] lg:justify-self-center">
            Basemap and hospital locations © OpenStreetMap contributors (ODbL). Capacity data simulated for
            demonstration. Not a clinical decision-support device.
          </p>
          <div className="flex items-center gap-4 md:col-span-2 lg:col-span-1 lg:justify-self-end">
            <p className="flex items-center gap-1.5 text-[11px] text-[var(--color-plum-600)]">
              Made for Mumbai <Heart className="size-3 text-[var(--color-orange)]" />
            </p>
            <Link
              href="/privacy"
              className="text-[11px] font-medium text-[var(--color-plum-600)] underline-offset-2 hover:text-[var(--color-plum)] hover:underline"
            >
              Privacy notice
            </Link>
            <a
              href="#"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-card-primary)] px-3 py-1.5 text-[11px] font-medium text-[var(--color-plum)] hover:border-[var(--color-plum)]/30"
            >
              Back to top <ArrowUp className="size-3" />
            </a>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}
