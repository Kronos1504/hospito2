"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useConvex } from "convex/react";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  Activity, Building2, ClipboardList, Database, ScrollText, Settings2, ShieldCheck, Users,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Label, Select } from "@/components/ui";
import { categoryMeta } from "@/lib/domain";
import { clockTime, cn, dateTime, fullDateTime } from "@/lib/utils";
import type { AdminData } from "@/lib/data/admin";

const ALL_ROLES = [
  "super_admin",
  "dispatcher",
  "ambulance_crew",
  "hospital_admin",
  "hospital_emergency_team",
  "family",
] as const;

const TABS = [
  { key: "users", label: "Users & roles", icon: Users },
  { key: "integrations", label: "Integrations", icon: Database },
  { key: "templates", label: "Requirement templates", icon: ClipboardList },
  { key: "audit", label: "Audit log", icon: ScrollText },
  { key: "settings", label: "Platform settings", icon: Settings2 },
] as const;

export function AdminWorkspace({ data }: { data: AdminData }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("users");
  const router = useRouter();
  const convex = useConvex();
  const [busy, setBusy] = useState<string | null>(null);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string[]>>({});
  const [templateDrafts, setTemplateDrafts] = useState<Record<string, string>>({});
  const [settingDrafts, setSettingDrafts] = useState<Record<string, string>>({});

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(null);
    }
  }

  async function saveSetting(key: string) {
    const current = data.settings.find((s) => s.key === key);
    const raw = settingDrafts[key] ?? JSON.stringify(current?.value ?? null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      toast.error("Value must be valid JSON.");
      return;
    }
    await run(
      `setting-${key}`,
      () => convex.mutation(api.users.updateSetting, { key, value: parsed }),
      "Setting saved",
    );
    setSettingDrafts((d) => {
      const next = { ...d };
      delete next[key];
      return next;
    });
  }

  function settingRaw(key: string, fallback: unknown): string {
    const current = data.settings.find((s) => s.key === key);
    const draft = settingDrafts[key];
    if (draft !== undefined) return draft;
    const value = current?.value ?? fallback;
    return typeof value === "string" ? value : String(value);
  }

  const CITY_NUMBER_KEYS = [
    "city_center_lat",
    "city_center_lon",
    "city_bbox_west",
    "city_bbox_south",
    "city_bbox_east",
    "city_bbox_north",
  ] as const;

  async function saveCityProfile() {
    setBusy("city-profile");
    try {
      const name = settingRaw("city_name", "Mumbai").trim();
      if (!name) throw new Error("City name is required.");
      await convex.mutation(api.users.updateSetting, { key: "city_name", value: name });
      for (const key of CITY_NUMBER_KEYS) {
        const n = Number(settingRaw(key, 0));
        if (!Number.isFinite(n)) throw new Error(`${key} must be a number.`);
        await convex.mutation(api.users.updateSetting, { key, value: n });
      }
      const monsoon = settingRaw("monsoon_mode", "false") === "true";
      await convex.mutation(api.users.updateSetting, { key: "monsoon_mode", value: monsoon });
      toast.success("City profile saved");
      setSettingDrafts((d) => {
        const next = { ...d };
        for (const key of ["city_name", ...CITY_NUMBER_KEYS, "monsoon_mode"]) delete next[key];
        return next;
      });
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the city profile.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
          Platform administration
        </p>
        <h1 className="text-h1 text-[var(--color-plum)]">Administration</h1>
        <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
          Accounts, integrations, clinical requirement defaults and the audit trail. Every action here is
          server-side authorised and recorded.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Hospitals", value: data.counts.hospitals, icon: Building2 },
          { label: "Ambulances", value: data.counts.ambulances, icon: Activity },
          { label: "Cases", value: data.counts.cases, icon: ClipboardList },
          { label: "Pre-alerts", value: data.counts.preAlerts, icon: Activity },
          { label: "Hazards", value: data.counts.hazards, icon: ShieldCheck },
          { label: "Accounts", value: data.counts.users, icon: Users },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className="p-3">
              <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--color-plum-400)]">
                <Icon className="size-3.5" /> {s.label}
              </p>
              <p className="mt-1 text-[22px] font-semibold tnum text-[var(--color-plum)]">{s.value}</p>
            </Card>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-hairline)] pb-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium",
                tab === t.key ? "bg-[var(--color-plum)] text-white" : "text-[var(--color-plum-600)] hover:bg-[var(--color-lavender-soft)]",
              )}
            >
              <Icon className="size-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "users" && (
        <Card className="overflow-hidden">
          <CardHeader title="Accounts" subtitle="Roles come from the database; a user cannot choose their own role" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left">
              <thead>
                <tr className="border-y border-[var(--color-hairline)] bg-[var(--color-canvas)]">
                  {["Name", "Email", "Roles", "Scope", "Status", "Actions"].map((h) => (
                    <th key={h} className="px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-400)]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className="border-b border-[var(--color-hairline)] last:border-0">
                    <td className="px-3 py-2.5 text-[12.5px] font-medium text-[var(--color-plum)]">
                      {u.fullName ?? "—"}
                      {u.isDemo && <span className="ml-1.5 text-[9.5px] uppercase tracking-wide text-[var(--color-plum-400)]">demo</span>}
                    </td>
                    <td className="px-3 py-2.5 text-[11.5px] text-[var(--color-plum-600)]">{u.email}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <Badge key={r} fg="var(--color-plum)" bg="var(--color-lavender-soft)">{r.replace(/_/g, " ")}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[11.5px] text-[var(--color-plum-600)]">{u.hospital ?? u.organization ?? "—"}</td>
                    <td className="px-3 py-2.5">
                      <Badge fg={u.isActive ? "#43866A" : "#C65B5B"} bg={u.isActive ? "#E6F1EC" : "#FBECEC"}>
                        {u.isActive ? "active" : "disabled"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-start gap-1.5">
                        <Button
                          size="sm"
                          variant={u.isActive ? "secondary" : "primary"}
                          loading={busy === `active-${u.id}`}
                          onClick={() =>
                            run(
                              `active-${u.id}`,
                              () =>
                                convex.mutation(api.users.setUserActive, {
                                  profileId: u.id as Id<"profiles">,
                                  isActive: !u.isActive,
                                }),
                              u.isActive ? "Account disabled" : "Account enabled",
                            )
                          }
                        >
                          {u.isActive ? "Disable" : "Enable"}
                        </Button>
                        <details className="text-[11px]">
                          <summary className="cursor-pointer text-[var(--color-plum-600)]">Edit roles</summary>
                          <div className="mt-1 flex flex-col gap-1">
                            {ALL_ROLES.map((r) => {
                              const cur = roleDrafts[u.id] ?? u.roles;
                              return (
                                <label key={r} className="flex items-center gap-1.5">
                                  <input
                                    type="checkbox"
                                    checked={cur.includes(r)}
                                    onChange={(e) => {
                                      const next = e.target.checked
                                        ? [...cur, r]
                                        : cur.filter((x) => x !== r);
                                      setRoleDrafts((d) => ({ ...d, [u.id]: next }));
                                    }}
                                  />
                                  {r.replace(/_/g, " ")}
                                </label>
                              );
                            })}
                            <Button
                              size="sm"
                              className="mt-1"
                              loading={busy === `roles-${u.id}`}
                              onClick={() =>
                                run(
                                  `roles-${u.id}`,
                                  () =>
                                    convex.mutation(api.users.setUserRoles, {
                                      profileId: u.id as Id<"profiles">,
                                      roles: (roleDrafts[u.id] ?? u.roles) as never,
                                    }),
                                  "Roles updated",
                                )
                              }
                            >
                              Save roles
                            </Button>
                          </div>
                        </details>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--color-hairline)] px-4 py-2.5 text-[11px] text-[var(--color-plum-400)]">
            Activations and role changes apply immediately and are written to the audit log. The last active super
            administrator cannot be disabled or demoted. There is no self-service role selection anywhere in the
            product.
          </p>
        </Card>
      )}

      {tab === "integrations" && (
        <Card>
          <CardHeader title="Integrations" subtitle="What is actually connected, and what is not" />
          <div className="space-y-1.5 px-4 pb-4">
            {data.integrations.map((i) => (
              <div key={i.key} className="flex flex-wrap items-start justify-between gap-2 rounded-[var(--radius-tile)] border border-[var(--color-hairline)] px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">{i.name}</p>
                  <p className="text-[11px] text-[var(--color-plum-600)]">
                    {i.category} · {i.provider ?? "no provider"}
                  </p>
                  {i.notes && <p className="mt-0.5 text-[10.5px] text-[var(--color-plum-400)]">{i.notes}</p>}
                </div>
                <div className="text-right">
                  <Badge
                    fg={i.status === "configured" ? "#43866A" : i.status === "degraded" ? "#D69A45" : i.status === "error" ? "#C65B5B" : "#94A3B8"}
                    bg={i.status === "configured" ? "#E6F1EC" : i.status === "degraded" ? "#FBF3E6" : i.status === "error" ? "#FBECEC" : "#F1F5F9"}
                  >
                    {i.status.replace("_", " ")}
                  </Badge>
                  <p className="mt-0.5 text-[10px] text-[var(--color-plum-400)]">
                    {i.lastSuccessAt ? `last ok ${clockTime(i.lastSuccessAt)}` : "never connected"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "templates" && (
        <Card>
          <CardHeader
            title="Requirement templates"
            subtitle="Defaults per emergency category. These are NOT clinically validated."
          />
          <div className="overflow-x-auto px-4 pb-4">
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="border-b border-[var(--color-hairline)]">
                  {["Category", "Capability", "Level", "Min", "Validation"].map((h) => (
                    <th key={h} className="py-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-400)]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.requirementTemplates.map((t) => (
                  <tr key={`${t.category}-${t.capabilityKey}`} className="border-b border-[var(--color-hairline)] last:border-0">
                    <td className="py-1.5 text-[11.5px] text-[var(--color-plum)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ background: categoryMeta(t.category).color }} />
                        {categoryMeta(t.category).label}
                      </span>
                    </td>
                    <td className="py-1.5 text-[11.5px] text-[var(--color-plum-800)]">{t.capabilityKey.replace(/_/g, " ")}</td>
                    <td className="py-1.5">
                      <Badge fg={t.level === "essential" ? "#C65B5B" : "#94A3B8"} bg={t.level === "essential" ? "#FBECEC" : "#F1F5F9"}>
                        {t.level}
                      </Badge>
                    </td>
                    <td className="py-1.5 text-[11.5px] tnum text-[var(--color-plum-800)]">{t.min}</td>
                    <td className="py-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Select
                          aria-label={`Validation status for ${t.capabilityKey}`}
                          value={templateDrafts[`${t.category}-${t.capabilityKey}`] ?? t.validationStatus}
                          onChange={(e) =>
                            setTemplateDrafts((d) => ({
                              ...d,
                              [`${t.category}-${t.capabilityKey}`]: e.target.value,
                            }))
                          }
                          className="h-7 py-0 text-[11px]"
                        >
                          <option value="default_unvalidated">default unvalidated</option>
                          <option value="validated">validated</option>
                          <option value="retired">retired</option>
                        </Select>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busy === `tpl-${t.category}-${t.capabilityKey}`}
                          onClick={() =>
                            run(
                              `tpl-${t.category}-${t.capabilityKey}`,
                              () =>
                                convex.mutation(api.users.validateTemplate, {
                                  category: t.category,
                                  capabilityKey: t.capabilityKey,
                                  validationStatus: (templateDrafts[`${t.category}-${t.capabilityKey}`] ??
                                    t.validationStatus) as "default_unvalidated" | "validated" | "retired",
                                }),
                              "Template status saved",
                            )
                          }
                        >
                          Save
                        </Button>
                      </div>
                      {t.validatedAt && (
                        <p className="mt-0.5 text-[10px] text-[var(--color-plum-400)]">
                          validated {fullDateTime(t.validatedAt)} IST
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--color-plum-400)]">
              New templates start as <code>default_unvalidated</code>. A super administrator can mark a template
              validated or retired here; the change is audited. Dispatch still confirms requirements per case.
            </p>
          </div>
        </Card>
      )}

      {tab === "audit" && (
        <Card>
          <CardHeader title="Audit log" subtitle="Most recent 60 actions across the platform" />
          <div className="max-h-[520px] overflow-y-auto px-4 pb-4">
            {data.audit.length === 0 ? (
              <EmptyState title="No audit entries" description="Actions will appear here as users work." />
            ) : (
              <ul className="space-y-1">
                {data.audit.map((a) => (
                  <li key={a.id} className="rounded-lg px-2 py-1.5 odd:bg-[var(--color-canvas)]">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-[11.5px] font-medium text-[var(--color-plum)]">
                        {a.action} <span className="text-[var(--color-plum-400)]">· {a.entityType}</span>
                      </p>
                      <p className="text-[10.5px] tnum text-[var(--color-plum-400)]">{dateTime(a.createdAt)}</p>
                    </div>
                    <p className="text-[10.5px] text-[var(--color-plum-600)]">
                      {a.actorLabel ?? "system"}
                      {a.caseId && (
                        <>
                          {" · "}
                          <Link href={`/emergencies/${a.caseId}`} className="underline underline-offset-2">case</Link>
                        </>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}

      {tab === "settings" && (
        <div className="space-y-4">
        <Card>
          <CardHeader
            title="City profile & weather"
            subtitle="Drives the city name, map centre, address-search bias, live incident bounding box and weather lookup"
          />
          <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <Label htmlFor="city-name">City name</Label>
              <Input
                id="city-name"
                value={settingRaw("city_name", "Mumbai")}
                onChange={(e) => setSettingDrafts((d) => ({ ...d, city_name: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="city-lat">Centre latitude</Label>
              <Input
                id="city-lat"
                value={settingRaw("city_center_lat", 19.076)}
                onChange={(e) => setSettingDrafts((d) => ({ ...d, city_center_lat: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="city-lon">Centre longitude</Label>
              <Input
                id="city-lon"
                value={settingRaw("city_center_lon", 72.8777)}
                onChange={(e) => setSettingDrafts((d) => ({ ...d, city_center_lon: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="city-monsoon">Monsoon mode (manual weather allowance)</Label>
              <Select
                id="city-monsoon"
                value={settingRaw("monsoon_mode", "false")}
                onChange={(e) => setSettingDrafts((d) => ({ ...d, monsoon_mode: e.target.value }))}
              >
                <option value="false">Off</option>
                <option value="true">On (+25% ETA when weather feed is low or unavailable)</option>
              </Select>
            </div>
            {CITY_NUMBER_KEYS.slice(2).map((key) => (
              <div key={key}>
                <Label htmlFor={key}>{key.replace("city_bbox_", "Bounding box ")}</Label>
                <Input
                  id={key}
                  value={settingRaw(key, 0)}
                  onChange={(e) => setSettingDrafts((d) => ({ ...d, [key]: e.target.value }))}
                />
              </div>
            ))}
            <div className="flex items-end sm:col-span-2">
              <Button size="sm" loading={busy === "city-profile"} onClick={() => void saveCityProfile()}>
                Save city profile
              </Button>
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Platform settings" subtitle="Non-secret configuration values" />
          <div className="space-y-1.5 px-4 pb-4">
            {data.settings.map((s) => (
              <div key={s.key} className="flex flex-wrap items-start justify-between gap-2 rounded-lg px-2 py-1.5 odd:bg-[var(--color-canvas)]">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[11.5px] font-semibold text-[var(--color-plum)]">{s.key}</p>
                  {s.description && <p className="text-[10.5px] text-[var(--color-plum-400)]">{s.description}</p>}
                  <p className="text-[10px] text-[var(--color-plum-400)]">
                    updated {fullDateTime(s.updatedAt)} IST
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    className="w-[180px] font-mono text-[11px]"
                    value={settingDrafts[s.key] ?? JSON.stringify(s.value)}
                    onChange={(e) =>
                      setSettingDrafts((d) => ({ ...d, [s.key]: e.target.value }))
                    }
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === `setting-${s.key}`}
                    onClick={() => void saveSetting(s.key)}
                  >
                    Save
                  </Button>
                </div>
              </div>
            ))}
            <p className="pt-1 text-[11px] text-[var(--color-plum-400)]">
              Enter values as JSON. Secret-like keys are rejected. Every change is written to the audit log.
            </p>
          </div>
        </Card>
        </div>
      )}
    </div>
  );
}
