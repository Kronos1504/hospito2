"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import {
  Activity, Ambulance, Bell, Building2, ChevronLeft, ClipboardList, Gauge,
  LayoutDashboard, LogOut, Menu, Radio, Route, Share2, ShieldCheck, Siren, X,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import type { AppRole } from "@/lib/auth";
import { Badge } from "@/components/ui";

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  roles: AppRole[];
  badge?: number;
};

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Operations",
    items: [
      { href: "/dashboard", label: "Command Center", icon: LayoutDashboard, roles: ["super_admin", "dispatcher"] },
      { href: "/emergencies/new", label: "Emergency intake", icon: Siren, roles: ["super_admin", "dispatcher"] },
      { href: "/ambulances", label: "Fleet & dispatch", icon: Ambulance, roles: ["super_admin", "dispatcher"] },
      { href: "/routing", label: "Routing & hazards", icon: Route, roles: ["super_admin", "dispatcher", "ambulance_crew"] },
      { href: "/coordination", label: "Agency coordination", icon: Share2, roles: ["super_admin", "dispatcher"] },
      { href: "/crew", label: "My assignment", icon: Radio, roles: ["ambulance_crew"] },
    ],
  },
  {
    section: "Hospital network",
    items: [
      { href: "/hospitals", label: "Readiness", icon: Building2, roles: ["super_admin", "dispatcher", "hospital_admin", "hospital_emergency_team"] },
      { href: "/pre-alerts", label: "Pre-alerts", icon: Bell, roles: ["super_admin", "dispatcher", "hospital_admin", "hospital_emergency_team"] },
    ],
  },
  {
    section: "Intelligence",
    items: [
      { href: "/case-tracking", label: "Case tracking", icon: ClipboardList, roles: ["super_admin", "dispatcher", "hospital_admin", "hospital_emergency_team"] },
      { href: "/analytics", label: "Analytics", icon: Activity, roles: ["super_admin", "dispatcher", "hospital_admin"] },
    ],
  },
  {
    section: "Platform",
    items: [
      { href: "/administration", label: "Administration", icon: ShieldCheck, roles: ["super_admin"] },
    ],
  },
];

export function AppShell({
  children,
  user,
  pendingCount = 0,
  cityName = "Mumbai",
}: {
  children: React.ReactNode;
  user: { fullName: string | null; email: string | null; roles: AppRole[]; primaryRole: AppRole | null; isDemo: boolean };
  pendingCount?: number;
  cityName?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut } = useAuthActions();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
  }

  const roleLabel = (user.primaryRole ?? "member").replace(/_/g, " ");
  const canSeePreAlerts = user.roles.some((r) =>
    ["super_admin", "dispatcher", "hospital_admin", "hospital_emergency_team"].includes(r),
  );

  return (
    <div className="flex min-h-screen bg-[var(--color-canvas)]">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[var(--color-hairline)] bg-[var(--color-bg-sidebar)] transition-[width,transform] duration-200",
          collapsed ? "w-[76px]" : "w-[248px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="flex h-16 items-center gap-2.5 px-4">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--color-plum)] text-white">
            <Siren className="size-4.5" strokeWidth={2.2} />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold leading-tight text-[var(--color-plum)]">Hospito</p>
              <p className="truncate text-[11px] text-[var(--color-plum-400)]">{cityName} network</p>
            </div>
          )}
          <button
            className="ml-auto hidden rounded-lg p-1.5 text-[var(--color-plum-400)] hover:bg-[var(--color-card-secondary)] lg:block"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <ChevronLeft className={cn("size-4 transition-transform", collapsed && "rotate-180")} />
          </button>
          <button
            className="ml-auto rounded-lg p-1.5 text-[var(--color-plum-400)] hover:bg-[var(--color-card-secondary)] lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 no-scrollbar">
          {NAV.map((group) => {
            const items = group.items.filter((i) => i.roles.some((r) => user.roles.includes(r)));
            if (items.length === 0) return null;
            return (
              <div key={group.section} className="mb-4">
                {!collapsed && (
                  <p className="mb-1.5 px-2 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[var(--color-text-muted)]">
                    {group.section}
                  </p>
                )}
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const active =
                      item.href === "/emergencies/new"
                        ? pathname.startsWith("/emergencies")
                        : pathname === item.href || pathname.startsWith(item.href + "/");
                    const Icon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          className={cn(
                            "group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                            active
                              ? "bg-[var(--color-plum)] text-white"
                              : "text-[var(--color-text-secondary)] hover:bg-[var(--color-card-secondary)]",
                          )}
                          title={collapsed ? item.label : undefined}
                        >
                          <Icon className={cn("size-4.5 shrink-0", active ? "text-white" : "text-[var(--color-text-muted)]")} />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                          {!collapsed && item.href === "/pre-alerts" && pendingCount > 0 && (
                            <span className="ml-auto rounded-full bg-[var(--color-critical)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {pendingCount}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-[var(--color-hairline)] p-3">
          <div className={cn("flex items-center gap-2.5 rounded-xl px-1.5 py-1.5", collapsed && "justify-center")}>
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--color-plum)] text-white">
              {initials(user.fullName)}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold leading-tight text-[var(--color-plum)]">
                  {user.fullName ?? user.email}
                </p>
                <p className="truncate text-[11px] capitalize text-[var(--color-plum-400)]">{roleLabel}</p>
              </div>
            )}
          </div>
          {!collapsed && user.isDemo && (
            <div className="mt-2 px-1.5">
              <Badge fg="var(--color-warning)" bg="var(--color-limited-soft)">Demo account</Badge>
            </div>
          )}
          <button
            onClick={handleSignOut}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-card-secondary)]",
              collapsed && "justify-center",
            )}
          >
            <LogOut className="size-4" />
            {!collapsed && "Sign out"}
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}

      {/* Main */}
      <div className={cn("flex min-w-0 flex-1 flex-col transition-[margin] duration-200", collapsed ? "lg:ml-[76px]" : "lg:ml-[248px]")}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-[var(--color-hairline)] bg-[var(--color-bg-dashboard)]/85 px-4 backdrop-blur-md lg:px-7">
          <button
            className="rounded-lg p-2 text-[var(--color-text-secondary)] hover:bg-[var(--color-card-secondary)] lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="flex items-center gap-2 text-[12.5px] text-[var(--color-text-muted)]">
            <Gauge className="size-4" />
            <span className="hidden sm:inline">Emergency operations · Mumbai</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Badge fg="var(--color-warning)" bg="var(--color-limited-soft)" dot>
              Simulated capacity feed
            </Badge>
            {canSeePreAlerts && (
              <Link
                href="/pre-alerts"
                className="grid size-9 place-items-center rounded-full border border-[var(--color-hairline)] bg-[var(--color-card-primary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-card-secondary)]"
                aria-label="Notifications"
              >
                <Bell className="size-4" />
              </Link>
            )}
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 py-5 lg:px-7 lg:py-6">{children}</main>
      </div>
    </div>
  );
}
