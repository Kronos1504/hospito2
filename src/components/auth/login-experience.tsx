"use client";

import { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Siren,
  type LucideIcon,
} from "lucide-react";
import { useSignInWithUsernamePassword } from "@convex-dev/auth/methods/username-password/react";
import { useConvex } from "convex/react";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/utils";

type RoleKey = "public" | "hospital" | "admin";

type Role = {
  key: RoleKey;
  index: string;
  title: string;
  caption: string;
  icon: LucideIcon;
  accent: string;
  headline: string;
  body: string;
  bullets: string[];
};

const ROLES: Role[] = [
  {
    key: "public",
    index: "01",
    title: "Public",
    caption: "Open to everyone",
    icon: Eye,
    accent: "#B78A9A",
    headline: "See the network at work.",
    body: "Hospital readiness, live activity and safety guidance — read-only, no account needed.",
    bullets: ["Hospital readiness board", "Live dispatch activity", "Ward coverage & safety"],
  },
  {
    key: "hospital",
    index: "02",
    title: "Hospital",
    caption: "Availability desk",
    icon: Building2,
    accent: "#6385A5",
    headline: "Keep the record honest.",
    body: "Update beds, specialists and receiving status so every dispatch sees what your hospital can actually take.",
    bullets: ["ICU & bed availability", "Specialists and equipment", "Inbound pre-alerts"],
  },
  {
    key: "admin",
    index: "03",
    title: "Administrator",
    caption: "Control room",
    icon: ShieldCheck,
    accent: "#8C5266",
    headline: "Watch the whole city.",
    body: "Every case, every dispatch, every permission — one audited control plane for the network.",
    bullets: ["Command centre & fleet", "Users, roles & integrations", "Audit trail & settings"],
  },
];

const DEMO: Record<Exclude<RoleKey, "public">, { email: string; label: string }[]> = {
  hospital: [
    { email: "hospital.admin@goldenhour.demo", label: "Hospital admin" },
    { email: "hospital.team@goldenhour.demo", label: "Emergency team" },
  ],
  admin: [
    { email: "admin@goldenhour.demo", label: "Super admin" },
    { email: "dispatcher@goldenhour.demo", label: "Dispatcher" },
  ],
};

const roleDestinations: Record<string, string> = {
  super_admin: "/administration",
  dispatcher: "/dashboard",
  hospital_admin: "/hospitals",
  hospital_emergency_team: "/pre-alerts",
  ambulance_crew: "/crew",
  family: "/public#track",
};

/** Demo build: the seeded demo password is pre-filled on every login door. */
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD || "HospitoDemo2026";

const inputBase =
  "h-12 w-full rounded-[14px] border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] pl-11 pr-3.5 text-[14.5px] text-[var(--color-plum)] placeholder:text-[var(--color-plum-400)] transition-colors focus:border-[var(--color-plum)] focus:bg-[var(--color-card-primary)] focus:outline-none focus:ring-4 focus:ring-[rgba(37,43,53,0.12)]";

function DoorCard({
  role,
  active,
  onSelect,
}: {
  role: Role;
  active: boolean;
  onSelect: () => void;
}) {
  const Icon = role.icon;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "group relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border px-4 py-4 text-left transition-all duration-300",
        active
          ? "border-white/40 bg-[var(--color-card-primary)]/[0.09] shadow-[0_24px_60px_-32px_rgba(0,0,0,0.9)]"
          : "border-white/10 hover:border-white/25 hover:bg-[var(--color-card-primary)]/[0.04]",
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px] transition-opacity duration-300"
        style={{ background: role.accent, opacity: active ? 1 : 0 }}
      />
      <span className="font-mono text-[10.5px] tracking-[0.14em] text-white/35">{role.index}</span>
      <span
        className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 transition-colors duration-300"
        style={{ color: active ? role.accent : "rgba(255,255,255,0.55)", background: active ? "rgba(255,255,255,0.07)" : "transparent" }}
      >
        <Icon className="size-[19px]" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="text-[15.5px] font-semibold tracking-[-0.01em] text-white">{role.title}</span>
          <span className="hidden text-[10px] font-medium uppercase tracking-[0.08em] text-white/40 sm:inline">
            {role.caption}
          </span>
        </span>
        <span className={cn("mt-0.5 block text-[12px] leading-snug", active ? "text-white/75" : "text-white/45")}>
          {role.body}
        </span>
      </span>
      <ArrowRight
        className={cn(
          "size-4 shrink-0 transition-all duration-300",
          active ? "translate-x-0 text-white/90" : "-translate-x-1 text-white/25 group-hover:translate-x-0 group-hover:text-white/60",
        )}
      />
    </button>
  );
}

function StaffPanel({ role }: { role: Exclude<RoleKey, "public"> }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const meta = ROLES.find((r) => r.key === role)!;
  const { signIn } = useSignInWithUsernamePassword(api.auth);
  const convex = useConvex();

  const demoTint = DEMO[role][0];

  const [email, setEmail] = useState(DEMO_PASSWORD ? demoTint.email : "");
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function resolveDestination() {
    const fallback = role === "hospital" ? "/hospitals" : "/administration";
    // Role comes from the database; the selected panel never grants access.
    try {
      const me = await convex.query(api.users.session, {});
      if (!me) return fallback;
      const primary = ["super_admin", "dispatcher", "hospital_admin", "hospital_emergency_team", "ambulance_crew", "family"].find(
        (r) => (me.roles as string[]).includes(r),
      );
      if (
        (primary === "hospital_admin" || primary === "hospital_emergency_team") &&
        me.hospitalIds[0]
      ) {
        return `/hospitals/${me.hospitalIds[0]}`;
      }
      return (primary && roleDestinations[primary]) ?? fallback;
    } catch {
      return fallback;
    }
  }

  async function signInWithPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    const result = await signIn({
      username: email.trim().toLowerCase(),
      password,
    });
    if (result.status !== "complete") {
      setError(
        result.userError.error === "INVALID_CREDENTIALS"
          ? "That email and password combination was not recognised."
          : result.userError.error === "USER_NOT_FOUND"
            ? "No account exists with that email address."
            : result.userError.error === "RATE_LIMITED"
              ? "Too many attempts. Try again in a few minutes."
              : "Sign-in failed. Check your details and try again.",
      );
      setLoading(false);
      return;
    }
    const destination = next && /^\/(?!\/)/.test(next) ? next : await resolveDestination();
    router.replace(destination);
    router.refresh();
  }

  async function sendReset() {
    setError(null);
    setNotice("Password resets are managed by your administrator. Ask them to set a new password for your account.");
  }

  function pickDemo(address: string) {
    setEmail(address);
    if (DEMO_PASSWORD) setPassword(DEMO_PASSWORD);
    setError(null);
    setNotice(null);
    requestAnimationFrame(() => passwordRef.current?.focus());
  }

  return (
    <div className="login-rise">
      <div
        className="grid size-12 place-items-center rounded-2xl"
        style={{ color: meta.accent, background: "rgba(255,255,255,0.08)" }}
      >
        <meta.icon className="size-5" strokeWidth={2} />
      </div>
      <p className="mt-5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--color-plum-400)]">
        {meta.caption} · {meta.index}
      </p>
      <h2 className="mt-1.5 text-[30px] font-semibold leading-[1.05] tracking-[-0.035em] text-[var(--color-plum)]">
        {meta.headline}
      </h2>
      <p className="mt-2 max-w-[38ch] text-[13px] leading-relaxed text-[var(--color-plum-600)]">
        {role === "hospital"
          ? "Sign in to report capacity and acknowledge inbound cases. Your hospital is assigned to your account."
          : "Sign in to monitor operations, manage access and audit every decision."}
      </p>

      <ul className="mt-4 space-y-1.5">
        {meta.bullets.map((b) => (
          <li key={b} className="flex items-center gap-2 text-[12px] text-[var(--color-plum-800)]">
            <span className="grid size-4 place-items-center rounded-full" style={{ background: "rgba(255,255,255,0.08)", color: meta.accent }}>
              <Check className="size-2.5" strokeWidth={3} />
            </span>
            {b}
          </li>
        ))}
      </ul>

      <form onSubmit={signInWithPassword} className="mt-5 space-y-3.5">
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-600)]">
            Work email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-[var(--color-plum-400)]" strokeWidth={2} />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={role === "hospital" ? "you@hospital.org" : "you@goldenhour.demo"}
              className={inputBase}
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <label htmlFor="login-password" className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-600)]">
              Password
            </label>
            <button
              type="button"
              onClick={sendReset}
              className="text-[11.5px] font-medium text-[var(--color-plum)] underline decoration-[var(--color-hairline-strong)] underline-offset-4 hover:decoration-[var(--color-orange)]"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-[var(--color-plum-400)]" strokeWidth={2} />
            <input
              ref={passwordRef}
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className={cn(inputBase, "pr-12")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl p-2 text-[var(--color-plum-400)] transition-colors hover:bg-[var(--color-lavender-soft)] hover:text-[var(--color-plum)]"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-[rgba(192,57,43,0.18)] bg-[var(--color-unavailable-soft)] px-3.5 py-2.5 text-[12px] leading-snug text-[var(--color-unavailable)]">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-xl border border-[rgba(31,138,91,0.18)] bg-[var(--color-ready-soft)] px-3.5 py-2.5 text-[12px] leading-snug text-[var(--color-ready)]">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--color-plum)] text-[14px] font-semibold text-white transition-colors hover:bg-[var(--color-plum-800)] disabled:opacity-60"
        >
          {loading ? "Signing in…" : "Sign in"}
          {!loading && <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />}
        </button>
      </form>

      <div className="mt-5 border-t border-[var(--color-hairline)] pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-plum-400)]">Demo accounts</p>
          <p className="text-[10px] text-[var(--color-plum-400)]">
            {DEMO_PASSWORD ? "Demo password pre-filled" : "Passwords issued separately"}
          </p>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {DEMO[role].map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => pickDemo(account.email)}
              className="group inline-flex items-center gap-2 rounded-full border border-[var(--color-hairline)] bg-[var(--color-card-primary)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--color-plum)] transition-colors hover:border-[var(--color-plum)]/35 hover:bg-[var(--color-lavender-soft)]"
            >
              <span className="size-1.5 rounded-full" style={{ background: meta.accent }} />
              {account.label}
              <ArrowUpRight className="size-3 text-[var(--color-plum-400)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => pickDemo("crew@goldenhour.demo")}
          className="mt-2 block text-[10px] text-[var(--color-plum-400)] underline decoration-[var(--color-hairline-strong)] underline-offset-2 hover:text-[var(--color-plum)]"
        >
          Ambulance crew demo · crew@goldenhour.demo
        </button>
      </div>
    </div>
  );
}

function PublicPanel() {
  return (
    <div className="login-rise">
      <div className="grid size-12 place-items-center rounded-2xl bg-[var(--color-lavender-soft)] text-[var(--color-plum)]">
        <Eye className="size-5" strokeWidth={2} />
      </div>
      <p className="mt-5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--color-plum-400)]">
        Public view · no account
      </p>
      <h2 className="mt-1.5 text-[30px] font-semibold leading-[1.05] tracking-[-0.035em] text-[var(--color-plum)]">
        The network, in the open.
      </h2>
      <p className="mt-2 max-w-[38ch] text-[13px] leading-relaxed text-[var(--color-plum-600)]">
        See hospital readiness, live dispatch activity and the safety guidance that runs alongside every case. Read-only
        and open to everyone.
      </p>

      <div className="mt-5 divide-y divide-[var(--color-hairline)] overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-canvas)]">
        {[
          ["Hospital readiness", "158 hospitals · Mumbai, Thane, Navi Mumbai"],
          ["Dispatch activity", "18 ambulances · 6 categories"],
          ["Coverage & safety", "Simulated capacity, labelled honestly"],
        ].map(([label, value], i) => (
          <div key={label} className="flex items-center gap-3 px-4 py-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--color-card-primary)] font-mono text-[10px] text-[var(--color-plum)]">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-[var(--color-plum)]">{label}</p>
              <p className="text-[10.5px] text-[var(--color-plum-600)]">{value}</p>
            </div>
            <span className="relative flex size-2">
              <span className="gh-node-ring absolute inline-flex size-full rounded-full bg-[var(--color-ready)]" />
              <span className="relative inline-flex size-2 rounded-full bg-[var(--color-ready)]" />
            </span>
          </div>
        ))}
      </div>

      <Link
        href="/public"
        className="group mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--color-orange)] text-[14px] font-semibold text-white transition-colors hover:bg-[var(--color-orange-deep)]"
      >
        Open the public view
        <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
      </Link>

      <p className="mt-4 flex items-start gap-2 text-[10.5px] leading-relaxed text-[var(--color-plum-400)]">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} />
        Capacity data is simulated for this demonstration and labelled as such on every screen.
      </p>
    </div>
  );
}

function Backdrop() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "radial-gradient(rgba(255,255,255,0.13) 1px, transparent 1.2px)",
          backgroundSize: "24px 24px",
          maskImage: "radial-gradient(ellipse 90% 80% at 35% 30%, #000 10%, transparent 78%)",
          WebkitMaskImage: "radial-gradient(ellipse 90% 80% at 35% 30%, #000 10%, transparent 78%)",
        }}
      />
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-[320px] rounded-full bg-[#8C5266]/25 blur-[100px]" />
      <div aria-hidden className="pointer-events-none absolute -left-32 top-1/3 size-[420px] rounded-full bg-[#B78A9A]/20 blur-[110px]" />
    </>
  );
}

function LoginExperienceInner() {
  const params = useSearchParams();
  const initial: RoleKey = (() => {
    const q = params.get("role");
    return q === "hospital" || q === "admin" ? q : "public";
  })();
  const [role, setRole] = useState<RoleKey>(initial);
  const meta = ROLES.find((r) => r.key === role)!;

  return (
    <div className="min-h-[100dvh] lg:grid lg:grid-cols-[1.04fr_0.96fr]">
      {/* Doorway */}
      <section className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-[var(--color-plum)] px-5 py-7 text-white sm:px-9 lg:px-12 lg:py-9">
        <Backdrop />
        <div aria-hidden className="pointer-events-none absolute bottom-0 right-0 hidden select-none font-mono text-[20vw] font-bold leading-none text-white/[0.02] lg:block">
          {meta.index}
        </div>

        <header className="relative flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-[var(--color-card-primary)] text-[var(--color-plum)]">
              <Siren className="size-4" strokeWidth={2.2} />
            </span>
            <span>
              <span className="block text-[14px] font-semibold leading-tight tracking-[-0.01em] text-white">Hospito</span>
              <span className="block text-[10.5px] text-white/55">Mumbai emergency network</span>
            </span>
          </Link>
          <span className="hidden items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 font-mono text-[9.5px] tracking-[0.08em] text-white/65 sm:inline-flex">
            <span className="size-1.5 rounded-full bg-[var(--color-ready)]" />
            NETWORK LIVE
          </span>
        </header>

        <div className="relative my-auto py-10 lg:py-12">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/50">Access control</p>
          <h1 className="mt-3 max-w-[12ch] text-balance text-[clamp(38px,4.6vw,62px)] font-semibold leading-[0.98] tracking-[-0.045em]">
            Three doors. One golden hour.
          </h1>
          <p className="mt-4 max-w-[44ch] text-[13.5px] leading-relaxed text-white/65">
            Public is open to everyone. Hospital and control-room access is provisioned by your organisation — your role
            comes from the database, never from this page.
          </p>

          <div className="mt-8 grid gap-2.5" role="group" aria-label="Choose access type">
            {ROLES.map((r) => (
              <DoorCard key={r.key} role={r} active={r.key === role} onSelect={() => setRole(r.key)} />
            ))}
          </div>
        </div>

        <footer className="relative flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[10px] text-white/45">
          <span className="inline-flex items-center gap-2">
            <span className="relative flex size-2">
              <span className="gh-node-ring absolute inline-flex size-full rounded-full bg-[var(--color-orange)]" />
              <span className="relative inline-flex size-2 rounded-full bg-[var(--color-orange)]" />
            </span>
            158 hospitals · 24 BMC wards · 18 ambulances
          </span>
          <span className="font-mono">19.0760° N · 72.8777° E</span>
        </footer>
      </section>

      {/* Auth panel */}
      <section className="relative flex min-h-[100dvh] flex-col bg-[var(--color-canvas)]">
        <div aria-hidden className="gh-dots pointer-events-none absolute inset-0 opacity-70" />
        <header className="relative flex items-center justify-between px-5 pt-6 sm:px-9 lg:px-12">
          <p className="flex items-center gap-2 text-[11px] text-[var(--color-plum-400)]">
            <Lock className="size-3.5" strokeWidth={2} />
            Secure access
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-card-primary)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--color-plum)] transition-colors hover:border-[var(--color-plum)]/30"
          >
            Public site
            <ArrowUpRight className="size-3.5" strokeWidth={2.2} />
          </Link>
        </header>

        <div className="relative flex flex-1 items-center justify-center px-5 py-8 sm:px-9 lg:px-12">
          <div
            className="w-full max-w-[430px] rounded-[26px] border border-[var(--color-hairline)] bg-[var(--color-card-primary)]/95 p-6 shadow-[var(--shadow-raised)] backdrop-blur-sm sm:p-8"
            key={role}
          >
            {role === "public" ? <PublicPanel /> : <StaffPanel role={role} />}
          </div>
        </div>

        <footer className="relative flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-hairline)] px-5 py-4 text-[10px] text-[var(--color-plum-400)] sm:px-9 lg:px-12">
          <span>Role-based access on every function · audited updates</span>
          <span className="flex items-center gap-3">
            <Link href="/privacy" className="font-medium underline-offset-2 hover:underline">
              Privacy notice
            </Link>
            <span className="font-mono">v1.0 · Mumbai</span>
          </span>
        </footer>
      </section>
    </div>
  );
}

export function LoginExperience() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[var(--color-plum)]" />}>
      <LoginExperienceInner />
    </Suspense>
  );
}
