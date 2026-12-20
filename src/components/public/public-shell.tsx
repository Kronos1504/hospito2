"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  BellRing,
  Building2,
  ChartColumn,
  Clock,
  Info,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Siren,
  X,
} from "lucide-react";
import { SEVERITY_META, type DashboardData } from "@/lib/public-dashboard";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Arithmetic IST clock so server and client render identical strings. */
function topbarClock(d: Date) {
  const ist = new Date(d.getTime() + 5.5 * 3600_000);
  const hh = String(ist.getUTCHours()).padStart(2, "0");
  const mm = String(ist.getUTCMinutes()).padStart(2, "0");
  return `${WEEKDAYS[ist.getUTCDay()]}, ${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()} • ${hh}:${mm}`;
}

function BrandMark() {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[linear-gradient(160deg,#3b82f6,#1d4ed8)] shadow-[0_10px_24px_-8px_rgba(59,130,246,0.8)]">
      <svg viewBox="0 0 24 24" className="size-[22px] text-white" fill="currentColor" aria-hidden="true">
        <rect x="9.4" y="3" width="5.2" height="18" rx="1.8" />
        <rect x="3" y="9.4" width="18" height="5.2" rx="1.8" />
      </svg>
    </span>
  );
}

function MumbaiSkyline() {
  return (
    <svg viewBox="0 0 240 96" className="h-[96px] w-full" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="gh-skyline-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0" />
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <rect width="240" height="96" fill="url(#gh-skyline-bg)" />
      <g fill="#0c2244">
        <rect x="4" y="52" width="18" height="44" />
        <rect x="26" y="62" width="12" height="34" />
        <rect x="42" y="44" width="16" height="52" />
        <rect x="62" y="58" width="14" height="38" />
        <rect x="166" y="50" width="14" height="46" />
        <rect x="184" y="40" width="18" height="56" />
        <rect x="206" y="56" width="12" height="40" />
        <rect x="222" y="48" width="14" height="48" />
      </g>
      <g fill="#12305c">
        <rect x="86" y="44" width="68" height="52" rx="2" />
        <rect x="82" y="40" width="76" height="6" rx="2" />
        <rect x="96" y="30" width="10" height="12" rx="1" />
        <rect x="134" y="30" width="10" height="12" rx="1" />
        <rect x="112" y="22" width="16" height="20" rx="1" />
      </g>
      <path d="M104 96V74a16 16 0 0 1 32 0V96Z" fill="#071224" />
      <rect y="90" width="240" height="6" fill="#0a1c38" opacity="0.85" />
    </svg>
  );
}

export function DashboardShell({
  data,
  onOpenMap,
  onOpenHospitals,
  onScrollTo,
  children,
}: {
  data: DashboardData;
  onOpenMap: () => void;
  onOpenHospitals: () => void;
  onScrollTo: (target: "top" | "activity" | "analytics") => void;
  children: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [now, setNow] = useState(() => new Date(data.generatedAt));

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, []);

  const criticalCount = data.emergencies.filter((e) => e.severity === "critical").length;
  const alerts = data.emergencies
    .filter((e) => e.severity === "critical" || e.severity === "serious")
    .slice(0, 4);

  const nav: Array<{
    key: string;
    label: string;
    icon: React.ElementType;
    active?: boolean;
    badge?: number;
    onClick?: () => void;
    href?: string;
  }> = [
    { key: "patient", label: "Emergency Help", icon: Siren, href: "/patient" },
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, active: true, onClick: () => onScrollTo("top") },
    { key: "map", label: "Live Map", icon: MapIcon, onClick: onOpenMap },
    { key: "hospitals", label: "Hospitals", icon: Building2, onClick: onOpenHospitals },
    {
      key: "activity",
      label: "Emergency Activity",
      icon: BellRing,
      badge: criticalCount > 0 ? criticalCount : undefined,
      onClick: () => onScrollTo("activity"),
    },
    { key: "analytics", label: "Analytics", icon: ChartColumn, onClick: () => onScrollTo("analytics") },
    { key: "about", label: "About the Network", icon: Info, href: "/" },
  ];

  const handleNav = (item: (typeof nav)[number]) => {
    setMenuOpen(false);
    item.onClick?.();
  };

  return (
    <div className="min-h-screen bg-[#050c1a] text-slate-100 selection:bg-blue-600 selection:text-white">
      {/* Ambient navy glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(70%_50%_at_75%_0%,rgba(29,78,216,0.16),transparent_60%),radial-gradient(50%_40%_at_0%_100%,rgba(14,116,144,0.10),transparent_60%)]"
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col border-r border-white/[0.06] bg-[linear-gradient(180deg,#07152d_0%,#081a36_48%,#0a2246_100%)] transition-transform duration-200 lg:translate-x-0",
          menuOpen ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Public dashboard navigation"
      >
        <div className="flex items-center gap-3 px-5 pb-5 pt-6">
          <BrandMark />
          <span className="min-w-0">
            <span
              className="block truncate text-[19px] font-semibold leading-tight tracking-[-0.02em] text-white"
              style={{ fontFamily: "var(--font-sora)" }}
            >
              Golden Hour
            </span>
            <span className="block truncate text-[10.5px] font-medium text-slate-400">
              Mumbai Emergency Network
            </span>
          </span>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Close menu"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="mt-1 flex-1 space-y-1 overflow-y-auto px-3.5 pb-3">
          {nav.map((item) =>
            item.href ? (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium text-slate-400 transition-colors hover:bg-white/[0.05] hover:text-slate-100"
              >
                <item.icon className="size-[17px] shrink-0" strokeWidth={1.9} />
                <span className="flex-1">{item.label}</span>
                <ArrowUpRight className="size-3.5 text-slate-500" />
              </Link>
            ) : (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNav(item)}
                aria-current={item.active ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[12.5px] font-medium transition-colors",
                  item.active
                    ? "bg-[linear-gradient(90deg,#2563eb,#1d4ed8)] text-white shadow-[0_10px_24px_-8px_rgba(37,99,235,0.75)]"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100",
                )}
              >
                <item.icon className="size-[17px] shrink-0" strokeWidth={1.9} />
                <span className="flex-1">{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={cn(
                      "grid min-w-[20px] place-items-center rounded-full px-1.5 text-[10px] font-bold leading-[18px]",
                      item.active ? "bg-white/20 text-white" : "bg-rose-500 text-white",
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            ),
          )}
        </nav>

        <div className="p-3.5">
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[linear-gradient(180deg,rgba(30,64,120,0.32),rgba(8,22,46,0.65))]">
            <MumbaiSkyline />
            <div className="-mt-2 px-3.5 pb-3.5">
              <p className="text-[13.5px] font-semibold text-white">Mumbai</p>
              <p className="text-[11px] text-slate-400">Emergency Network</p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-[10.5px] font-medium text-emerald-400">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                Simulated capacity &amp; fleet
              </p>
            </div>
          </div>
        </div>
      </aside>

      {menuOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-40 bg-[#02060f]/70 backdrop-blur-sm lg:hidden"
        />
      )}

      <div className="relative lg:pl-[248px]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/[0.05] bg-[#050c1a]/85 px-4 backdrop-blur-md lg:px-6">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>

          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex items-center gap-2 whitespace-nowrap text-[12.5px] font-medium text-slate-200">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-50" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
              </span>
              <span className="hidden sm:inline">All Systems Operational</span>
              <span className="sm:hidden">Operational</span>
            </span>
            <span className="hidden h-4 w-px bg-white/10 md:block" />
            <span className="hidden items-center gap-1.5 whitespace-nowrap text-[12px] text-slate-400 md:inline-flex">
              <Clock className="size-3.5" />
              {topbarClock(now)}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
            <span
              title="Capacity, fleet positions and incident map locations are simulated for this demonstration. Analytics and activity are computed from the network's case records."
              className="hidden items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[10.5px] font-medium text-amber-300 xl:inline-flex"
            >
              <Info className="size-3" />
              Simulated capacity
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                aria-label={`Notifications${criticalCount > 0 ? ` (${criticalCount} critical)` : ""}`}
                aria-expanded={bellOpen}
                className="relative grid size-9 place-items-center rounded-full text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                <Bell className="size-[18px]" />
                {criticalCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 grid min-w-[17px] place-items-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold leading-[17px] text-white">
                    {criticalCount}
                  </span>
                )}
              </button>
              {bellOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Close notifications"
                    onClick={() => setBellOpen(false)}
                    className="fixed inset-0 z-20 cursor-default"
                  />
                  <div className="absolute right-0 top-11 z-30 w-[300px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-[#1c3a63]/80 bg-[#081a33] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.9)]">
                    <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
                      <p className="text-[12.5px] font-semibold text-white">Active emergency alerts</p>
                      <span className="text-[10.5px] text-slate-400">{alerts.length} shown</span>
                    </div>
                    {alerts.length === 0 ? (
                      <p className="px-4 py-4 text-[11.5px] text-slate-400">
                        No critical or serious emergencies in this snapshot.
                      </p>
                    ) : (
                      <ul className="divide-y divide-white/[0.06]">
                        {alerts.map((e) => {
                          const sev = SEVERITY_META[e.severity];
                          return (
                            <li key={e.id} className="flex items-start gap-2.5 px-4 py-2.5">
                              <span
                                className="mt-1.5 size-2 shrink-0 rounded-full"
                                style={{ background: sev.color }}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[12px] font-medium text-slate-100">
                                  {e.severityLabel} · {e.categoryLabel}
                                </p>
                                <p className="truncate text-[10.5px] text-slate-400">
                                  {e.ref} · {e.area} · {e.statusLabel}
                                </p>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setBellOpen(false);
                          onScrollTo("activity");
                        }}
                        className="text-[11.5px] font-semibold text-blue-400 hover:text-blue-300"
                      >
                        View activity
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBellOpen(false);
                          onOpenMap();
                        }}
                        className="text-[11.5px] font-semibold text-blue-400 hover:text-blue-300"
                      >
                        Open live map →
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] pl-1.5 pr-3 text-[12px] font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <span className="grid size-6 place-items-center rounded-full bg-[#1e3a8a] text-[9.5px] font-bold text-white">
                GH
              </span>
              <span className="hidden sm:inline">Staff sign-in</span>
              <ArrowUpRight className="hidden size-3.5 text-slate-400 sm:block" />
            </Link>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}
