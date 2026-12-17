import Link from "next/link";
import { connection } from "next/server";
import {
  Activity,
  ArrowRight,
  BedDouble,
  BellRing,
  Building2,
  Check,
  Clock,
  Construction,
  Droplets,
  HeartPulse,
  MapPin,
  Radio,
  Route,
  ShieldCheck,
  Siren,
  TrafficCone,
  TriangleAlert,
} from "lucide-react";
import { Badge, Card, CardHeader } from "@/components/ui";
import { EmergencyMap, type MapMarker } from "@/components/maps/emergency-map";
import { PublicShell } from "@/components/public/public-shell";
import { TrackCase } from "@/components/public/track-case";
import { getLiveIncidentFeed } from "@/lib/traffic";
import { getPublicConfig } from "@/lib/config";
import { publicQuery } from "@/lib/convex/server";
import { api } from "@convex/_generated/api";
import { CASE_STATUS_LABEL, categoryMeta, type CaseStatus } from "@/lib/domain";
import { cn, relativeTime } from "@/lib/utils";

// Live traffic and network state are read per request; a static snapshot would go stale.
export const instant = false;

export const metadata = {
  title: "Public network view · Hospito",
  description:
    "A read-only dashboard of Mumbai's emergency-response network: hospital readiness, dispatch activity, road incidents and family case tracking.",
};

const READINESS = {
  ready: { label: "Ready", fg: "#43866A", bg: "#E6F1EC" },
  limited: { label: "Limited", fg: "#D69A45", bg: "#FBF3E6" },
  unavailable: { label: "Unavailable", fg: "#C65B5B", bg: "#FBECEC" },
  unknown: { label: "Unknown", fg: "#94A3B8", bg: "#F1F5F9" },
} as const;

type ReadinessKey = keyof typeof READINESS;

function readinessKey(value: string): ReadinessKey {
  return value in READINESS ? (value as ReadinessKey) : "unknown";
}

const FALLBACK_HAZARDS = [
  { icon: TriangleAlert, title: "Waterlogging", where: "Hindmata junction", time: "Illustrative" },
  { icon: Route, title: "Road closure", where: "Western Express Highway, Andheri", time: "Illustrative" },
  { icon: TriangleAlert, title: "Diversion", where: "Sion–Dharavi link road", time: "Illustrative" },
];

const INCIDENT_ICON: Record<string, React.ElementType> = {
  accident: TriangleAlert,
  congestion: TrafficCone,
  road_closure: Route,
  construction: Construction,
  flooding: Droplets,
  waterlogging: Droplets,
  other: MapPin,
};

const SAFETY = [
  {
    icon: Siren,
    title: "Call 108 in an emergency",
    body: "This dashboard is informational. It does not dispatch help.",
  },
  {
    icon: ShieldCheck,
    title: "Capacity is simulated",
    body: "Bed counts and updates are demonstration data, labelled on every row.",
  },
  {
    icon: Radio,
    title: "No patient identity",
    body: "The public view excludes clinical notes, names, case numbers and tracking tokens.",
  },
  {
    icon: Check,
    title: "A human confirms",
    body: "Destinations and routing changes are approved by a dispatcher.",
  },
];

function ReadinessPill({ readiness, className }: { readiness: ReadinessKey; className?: string }) {
  const meta = READINESS[readiness];
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold",
        className,
      )}
      style={{ color: meta.fg, background: meta.bg }}
    >
      <span className="size-1.5 rounded-full" style={{ background: meta.fg }} />
      {meta.label}
    </span>
  );
}

function clock(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

export default async function PublicNetworkPage() {
  // Live network data is per-request; do not prerender this route.
  await connection();
  const [{ incidents, total }, network, { city }] = await Promise.all([
    getLiveIncidentFeed(),
    publicQuery(api.hospitals.publicNetwork, {}),
    getPublicConfig(),
  ]);
  const live = Boolean(process.env.TOMTOM_API_KEY);
  const nowMs = new Date(network.generatedAt).getTime();
  const hospitals = network.hospitals;
  const fleet = network.fleet;
  const readyCount = hospitals.filter((h) => h.readiness === "ready").length;
  const readyOrLimited = hospitals.filter(
    (h) => h.readiness === "ready" || h.readiness === "limited",
  ).length;

  const markers: MapMarker[] = hospitals.map((h) => ({
    id: h.id,
    lat: h.lat,
    lon: h.lon,
    kind: "hospital",
    label: h.shortName ?? h.name,
    color: READINESS[readinessKey(h.readiness)].fg,
  }));

  const roadRows = incidents.length
    ? incidents.slice(0, 5).map((i) => ({
        id: i.id,
        icon: INCIDENT_ICON[i.type] ?? MapPin,
        title: i.title,
        where: i.description ?? i.type.replace(/_/g, " "),
        time: clock(i.reportedAt),
        severity: i.severity,
      }))
    : FALLBACK_HAZARDS.map((h) => ({
        id: h.title + h.where,
        icon: h.icon,
        title: h.title,
        where: h.where,
        time: h.time,
        severity: null,
      }));

  const kpis = [
    { label: "Hospitals in network", value: String(hospitals.length), hint: "Active hospitals in the database" },
    {
      label: "Ready now",
      value: String(readyCount),
      hint: `${readyOrLimited} ready or limited · general readiness`,
    },
    {
      label: "Ambulances active",
      value: String(fleet.total),
      hint: `${fleet.available} available · ${fleet.committed} committed`,
    },
    {
      label: "Active emergencies",
      value: String(network.activeCount),
      hint: network.activeCount > 12 ? "Latest 12 listed below" : "Listed below without identity",
    },
    {
      label: "Road incidents",
      value: live ? String(total) : "—",
      hint: live ? "TomTom live feed · worst 120 shown" : "Live feed not configured",
    },
    { label: "Wards covered", value: "24", hint: "Real OSM boundaries" },
  ];

  const fleetRows: Array<[string, number, string]> = [
    ["Available", fleet.available, "#43866A"],
    ["Committed", fleet.committed, "#C65B5B"],
    ["At hospital / returning", fleet.atHospital, "#B78A9A"],
    ["Offline", fleet.offline, "#94A3B8"],
    ["Out of service", fleet.outOfService, "#C65B5B"],
  ];

  return (
    <PublicShell live={live}>
      <div className="space-y-5">
        {/* Header */}
        <div id="overview" className="scroll-mt-24 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
              Public network view
            </p>
            <h1 className="text-h1 text-[var(--color-plum)]">{city.name}, right now</h1>
            <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
              Hospital readiness, dispatch activity and road conditions across the network. Read-only — capacity is
              simulated and labelled, traffic data is live.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge fg="#43866A" bg="#E6F1EC" dot>
              Read-only public view
            </Badge>
            {live && (
              <Badge fg="#B78A9A" bg="#F1F5F9" dot>
                TomTom traffic live
              </Badge>
            )}
          </div>
        </div>

        {/* KPIs */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          {kpis.map((k) => (
            <Card key={k.label} className="p-4">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">
                {k.label}
              </p>
              <p className="text-metric mt-2 text-[var(--color-plum)]">{k.value}</p>
              <p className="mt-2 text-[11px] leading-snug text-[var(--color-plum-400)]">{k.hint}</p>
            </Card>
          ))}
        </div>

        {/* Map + activity */}
        <div id="activity" className="scroll-mt-24 grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <Card className="overflow-hidden">
            <CardHeader
              title="Network map"
              subtitle="Hospitals by readiness · live congestion overlay"
              action={<Badge fg="#B78A9A" bg="#F1F5F9">OpenStreetMap</Badge>}
            />
            <EmergencyMap
              markers={markers}
              fitTo={hospitals.map((h) => [h.lon, h.lat] as [number, number])}
              className="h-[420px] w-full rounded-none border-0 border-t border-[var(--color-hairline)]"
            />
            <div className="flex flex-wrap items-center gap-3 border-t border-[var(--color-hairline)] px-4 py-2.5">
              {Object.entries(READINESS)
                .slice(0, 3)
                .map(([key, meta]) => (
                  <span key={key} className="inline-flex items-center gap-1.5 text-[10.5px] text-[var(--color-plum-600)]">
                    <span className="size-2 rounded-full" style={{ background: meta.fg }} /> {meta.label}
                  </span>
                ))}
              <span className="ml-auto text-[10.5px] text-[var(--color-plum-400)]">
                {live ? "Traffic flow © TomTom" : "Traffic overlay unavailable"}
              </span>
            </div>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader
                title="In progress"
                subtitle={`${network.activeCount} active emergencies`}
                action={
                  <Badge fg="#D69A45" bg="#FBF3E6">
                    No patient identity
                  </Badge>
                }
              />
              {network.activeCases.length === 0 ? (
                <p className="px-5 pb-5 text-[12px] text-[var(--color-plum-600)]">
                  No active emergencies right now.
                </p>
              ) : (
                <ul className="max-h-[300px] divide-y divide-[var(--color-hairline)] overflow-y-auto px-5 pb-4">
                  {network.activeCases.map((c) => {
                    const cat = categoryMeta(c.category);
                    const status = CASE_STATUS_LABEL[c.status as CaseStatus] ?? c.status;
                    return (
                      <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] text-[var(--color-plum-400)]">
                            {c.locality ?? c.wardCode ?? "Mumbai"}
                          </p>
                          <span className="rounded-full bg-[var(--color-plum)]/[0.06] px-2 py-0.5 text-[9px] font-bold tracking-[0.06em] text-[var(--color-plum)]">
                            {(c.acuity ?? "unknown").replace(/_/g, " ")}
                          </span>
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[13px] font-semibold text-[var(--color-plum)]">
                          <span className="inline-block size-2.5 rounded-full" style={{ background: cat.color }} />
                          {cat.label}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--color-plum-600)]">
                          <MapPin className="size-3" /> {c.locality ?? "Mumbai"}
                          <ArrowRight className="size-3" /> {c.hospitalName ?? "Destination pending"}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="text-[var(--color-plum-400)]">
                            {status} · {relativeTime(c.createdAt, nowMs)}
                            {c.provenance === "simulated" ? " · simulated record" : ""}
                          </span>
                          <span className="font-semibold text-[var(--color-plum)]">
                            {c.etaAt ? `ETA ${clock(c.etaAt)}` : "ETA pending"}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Fleet status"
                subtitle={`${fleet.total} active ambulances`}
                action={<Badge fg="#D69A45" bg="#FBF3E6">Simulated</Badge>}
              />
              <div className="space-y-2.5 px-5 pb-5">
                {fleetRows.map(([label, count, color]) => (
                  <div key={label}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--color-plum-600)]">{label}</span>
                      <span className="font-semibold tabular-nums text-[var(--color-plum)]">{count}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--color-lavender-soft)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${fleet.total > 0 ? (count / fleet.total) * 100 : 0}%`,
                          background: color,
                        }}
                      />
                    </div>
                  </div>
                ))}
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--color-canvas)] px-3 py-2 text-[10.5px] text-[var(--color-plum-600)]">
                  <BellRing className="size-3.5 shrink-0 text-[var(--color-orange)]" />
                  Every dispatch is confirmed by a human.
                </div>
              </div>
            </Card>
          </div>
        </div>

        {/* Readiness */}
        <Card id="readiness" className="scroll-mt-24 overflow-hidden">
          <CardHeader
            title="Hospital readiness"
            subtitle="Derived from real general requirements · capacity data is simulated"
            action={<Badge fg="#D69A45" bg="#FBF3E6">Simulated capacity</Badge>}
          />
          <div>
            <div className="hidden grid-cols-[minmax(0,1.7fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,0.7fr)] gap-4 border-y border-[var(--color-hairline)] bg-[var(--color-canvas)] px-5 py-2.5 text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--color-plum-400)] md:grid">
              <span>Hospital</span>
              <span>Type</span>
              <span>ICU beds</span>
              <span>Readiness</span>
              <span className="text-right">Reported</span>
            </div>
            <ul className="max-h-[560px] divide-y divide-[var(--color-hairline)] overflow-y-auto">
              {hospitals.map((h) => {
                const rk = readinessKey(h.readiness);
                return (
                  <li
                    key={h.id}
                    className="px-5 py-4 md:grid md:grid-cols-[minmax(0,1.7fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,0.7fr)] md:items-center md:gap-4"
                  >
                    <div className="flex items-start justify-between gap-3 md:block md:min-w-0">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--color-lavender-soft)] text-[var(--color-plum)]">
                          <Building2 className="size-4" strokeWidth={1.9} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-[var(--color-plum)]">{h.name}</p>
                          <p className="text-[10.5px] text-[var(--color-plum-400)]">
                            {h.locality ?? `Ward ${h.wardCode ?? "—"}`}
                          </p>
                        </div>
                      </div>
                      <ReadinessPill readiness={rk} className="md:hidden" />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 md:mt-0 md:contents">
                      <p className="text-[11.5px] text-[var(--color-plum-600)]">{h.type.replace("_", " ")}</p>
                      <p className="flex items-center gap-1.5 text-[12px] font-medium tabular-nums text-[var(--color-plum-800)]">
                        <BedDouble className="size-3.5 text-[var(--color-plum-400)]" />
                        {h.icuAvailable === null || h.icuTotal === null
                          ? "Unknown"
                          : `${h.icuAvailable} / ${h.icuTotal}`}
                      </p>
                      <ReadinessPill readiness={rk} className="hidden md:inline-flex" />
                      <p className="flex items-center gap-1.5 text-[10.5px] text-[var(--color-plum-400)] md:justify-end">
                        <Clock className="size-3" />
                        {h.lastReportedAt ? relativeTime(h.lastReportedAt, nowMs) : "No report"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <p className="border-t border-[var(--color-hairline)] px-5 py-3 text-[10.5px] leading-relaxed text-[var(--color-plum-400)]">
            Hospital names and locations are real (OpenStreetMap). Capacity, ICU counts and timestamps are simulated for
            this demonstration and labelled on every row. Readiness re-checks the general requirement templates on each
            page load.
          </p>
        </Card>

        {/* Roads + track + safety */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card id="roads" className="scroll-mt-24">
            <CardHeader
              title="Road conditions"
              subtitle={live ? "Live incidents from TomTom" : "Illustrative reports"}
              action={
                live ? (
                  <Badge fg="#43866A" bg="#E6F1EC" dot>
                    Live
                  </Badge>
                ) : (
                  <Badge fg="#D69A45" bg="#FBF3E6">Snapshot</Badge>
                )
              }
            />
            <ul className="space-y-3 px-5 pb-5">
              {roadRows.map((h) => (
                <li key={h.id} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--color-orange-soft)] text-[var(--color-orange-deep)]">
                    <h.icon className="size-4" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-[var(--color-plum)]">{h.title}</p>
                    <p className="text-[11px] leading-snug text-[var(--color-plum-600)]">{h.where}</p>
                    <p className="mt-0.5 text-[10px] text-[var(--color-plum-400)]">{h.time}</p>
                  </div>
                  {h.severity && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.05em]"
                      style={{
                        color: h.severity === "high" ? "#C65B5B" : "#D69A45",
                        background: h.severity === "high" ? "#FBECEC" : "#FBF3E6",
                      }}
                    >
                      {h.severity}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card id="track" className="scroll-mt-24 p-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[var(--color-lavender-soft)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--color-plum)]">
              <HeartPulse className="size-3.5" /> Family access
            </span>
            <h2 className="mt-3 text-[22px] font-semibold leading-tight tracking-[-0.03em] text-[var(--color-plum)]">
              Track a loved one&apos;s case.
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--color-plum-600)]">
              The emergency desk shares a private link. It shows case status, receiving hospital and ETA — nothing more
              than the family needs.
            </p>
            <TrackCase />
            <p className="mt-3 flex items-start gap-2 text-[10.5px] leading-relaxed text-[var(--color-plum-400)]">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
              Tokens expire, can be revoked, and never expose clinical notes or patient identity.
            </p>
          </Card>

          <Card id="safety" className="scroll-mt-24">
            <CardHeader title="Safety & honesty" subtitle="How to read this page" />
            <ul className="space-y-3 px-5 pb-5">
              {SAFETY.map((s) => (
                <li key={s.title} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--color-lavender-soft)] text-[var(--color-plum)]">
                    <s.icon className="size-4" strokeWidth={1.9} />
                  </span>
                  <div>
                    <p className="text-[12px] font-semibold text-[var(--color-plum)]">{s.title}</p>
                    <p className="text-[11px] leading-snug text-[var(--color-plum-600)]">{s.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        {/* Provenance */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[var(--color-hairline)] bg-[var(--color-card-primary)] px-4 py-3">
          <p className="flex items-center gap-2 text-[11px] text-[var(--color-plum-600)]">
            <MapPin className="size-3.5 text-[var(--color-orange)]" />
            Geography © OpenStreetMap contributors · Mumbaikars can reach 108 for help
          </p>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-[10.5px] text-[var(--color-plum-400)]">
              <Activity className="size-3.5" /> Snapshot taken {clock(network.generatedAt)} · refreshes on page load
            </span>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--color-plum)] hover:underline"
            >
              Staff sign-in <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 px-1 pb-4 text-[10.5px] text-[var(--color-plum-400)]">
          <p>
            Hospito · Mumbai emergency network · public read-only dashboard ·{" "}
            <Link href="/privacy" className="font-medium underline-offset-2 hover:underline">
              Privacy notice
            </Link>
          </p>
          <p>Demonstration snapshot · simulated capacity · not a clinical decision-support device</p>
        </footer>
      </div>
    </PublicShell>
  );
}
