"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Building2,
  HeartPulse,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  Siren,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "#overview", label: "Overview", icon: LayoutDashboard },
  { href: "#activity", label: "Live activity", icon: Activity },
  { href: "#readiness", label: "Hospital readiness", icon: Building2 },
  { href: "#track", label: "Track a case", icon: HeartPulse },
  { href: "#safety", label: "Safety & honesty", icon: ShieldCheck },
];

export function PublicShell({ children, live }: { children: React.ReactNode; live: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col border-r border-[var(--color-hairline)] bg-[var(--color-card-primary)] transition-transform duration-200",
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="flex h-16 items-center gap-2.5 px-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--color-plum)] text-white">
            <Siren className="size-4" strokeWidth={2.2} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] font-semibold leading-tight tracking-[-0.01em] text-[var(--color-plum)]">
              Hospito
            </span>
            <span className="block truncate text-[10.5px] text-[var(--color-plum-400)]">Mumbai emergency network</span>
          </span>
          <button
            onClick={() => setOpen(false)}
            className="ml-auto rounded-lg p-1.5 text-[var(--color-plum-400)] hover:bg-[var(--color-lavender-soft)] lg:hidden"
            aria-label="Close menu"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="px-4 pt-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--color-plum-600)]">
            <span className="size-1.5 rounded-full bg-[var(--color-ready)]" />
            Public view · read-only
          </span>
        </div>

        <nav className="mt-4 flex-1 space-y-0.5 px-3">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-[var(--color-plum-600)] hover:bg-[var(--color-lavender-soft)] hover:text-[var(--color-plum)]"
            >
              <item.icon className="size-4 shrink-0" strokeWidth={1.9} />
              {item.label}
            </a>
          ))}
        </nav>

        <div className="space-y-2 border-t border-[var(--color-hairline)] p-3">
          <p className="rounded-lg bg-[var(--color-canvas)] px-2.5 py-2 text-[10px] leading-relaxed text-[var(--color-plum-400)]">
            This view never exposes patient identity, clinical notes or case tokens.
          </p>
          <Link
            href="/login"
            className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-plum)] text-[12px] font-semibold text-white hover:bg-[var(--color-plum-800)]"
          >
            Staff sign-in <ArrowUpRight className="size-3.5" />
          </Link>
          <Link
            href="/"
            className="flex h-8 items-center justify-center rounded-lg text-[11.5px] font-medium text-[var(--color-plum-600)] hover:bg-[var(--color-lavender-soft)]"
          >
            About the network
          </Link>
          <Link
            href="/privacy"
            className="flex h-8 items-center justify-center rounded-lg text-[11.5px] font-medium text-[var(--color-plum-600)] hover:bg-[var(--color-lavender-soft)]"
          >
            Privacy notice
          </Link>
        </div>
      </aside>

      {open && (
        <button
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-[rgba(17,24,39,0.35)] lg:hidden"
        />
      )}

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[var(--color-hairline)] bg-[var(--color-card-primary)]/85 px-4 backdrop-blur-md lg:px-6">
          <button
            onClick={() => setOpen(true)}
            className="rounded-lg p-1.5 text-[var(--color-plum-600)] hover:bg-[var(--color-lavender-soft)] lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[var(--color-plum-400)]">
              Public network
            </p>
            <p className="truncate text-[12.5px] font-semibold text-[var(--color-plum)]">
              Mumbai emergency response
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-card-primary)] px-2.5 py-1 text-[10px] font-semibold text-[var(--color-plum-600)] sm:inline-flex">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--color-ready)] opacity-60" />
                <span className="relative inline-flex size-1.5 rounded-full bg-[var(--color-ready)]" />
              </span>
              {live ? "Live traffic · simulated capacity" : "Demonstration snapshot"}
            </span>
            <Link
              href="/login"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--color-plum)] px-4 text-[12px] font-semibold text-white hover:bg-[var(--color-plum-800)]"
            >
              <span className="sm:hidden">Sign in</span>
              <span className="hidden sm:inline">Staff sign-in</span>
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-5 lg:px-6">{children}</main>
      </div>
    </div>
  );
}
