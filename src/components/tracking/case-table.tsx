"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Filter, Search, Siren } from "lucide-react";
import { Button, Card, EmptyState, Input, Select } from "@/components/ui";
import { CASE_STATUS_LABEL, EMERGENCY_CATEGORIES, categoryMeta, type CaseStatus } from "@/lib/domain";
import { clockTime, cn, dateTime } from "@/lib/utils";
import type { CaseListRow } from "@/lib/data/cases";

export function CaseTable({
  rows,
  wards,
  initial,
}: {
  rows: CaseListRow[];
  wards: Array<{ code: string; name: string }>;
  initial: { q: string; category: string; status: string; ward: string; from: string; to: string };
}) {
  const router = useRouter();
  const [q, setQ] = useState(initial.q);
  const [category, setCategory] = useState(initial.category);
  const [status, setStatus] = useState(initial.status);
  const [ward, setWard] = useState(initial.ward);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [sortKey, setSortKey] = useState<"createdAt" | "caseNumber" | "status">("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  function apply() {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category !== "all") params.set("category", category);
    if (status !== "all") params.set("status", status);
    if (ward !== "all") params.set("ward", ward);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    router.push(`/case-tracking?${params.toString()}`);
  }

  function reset() {
    setQ(""); setCategory("all"); setStatus("all"); setWard("all"); setFrom(""); setTo("");
    router.push("/case-tracking");
  }

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "caseNumber") return a.caseNumber.localeCompare(b.caseNumber) * dir;
      if (sortKey === "status") return a.status.localeCompare(b.status) * dir;
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  function exportCsv() {
    const header = ["case_number", "category", "status", "acuity", "ward", "locality", "hospital", "ambulance", "created_at", "eta_at", "provenance"];
    const lines = sorted.map((r) =>
      [
        r.caseNumber, r.category, r.status, r.acuity, r.wardCode ?? "", r.locality ?? "",
        r.hospitalName ?? "", r.ambulanceCallSign ?? "", r.createdAt, r.etaAt ?? "", r.provenance,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
    const csv = [header.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hospito-cases-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
            Case management
          </p>
          <h1 className="text-h1 text-[var(--color-plum)]">Emergency cases</h1>
          <p className="mt-1.5 text-[14px] text-[var(--color-plum-600)]">
            {rows.length} cases in this view. Filters apply to the query, not just the display.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Link
            href="/emergencies/new"
            className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--color-orange)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--color-orange-tint)]"
          >
            <Siren className="size-4" /> New emergency
          </Link>
        </div>
      </div>

      <Card className="p-3">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-plum-400)]" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Case number" className="pl-9" onKeyDown={(e) => e.key === "Enter" && apply()} />
          </div>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="all">All categories</option>
            {EMERGENCY_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="all">All statuses</option>
            <option value="active">Active only</option>
            <option value="completed">Completed</option>
            {Object.entries(CASE_STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
          <Select value={ward} onChange={(e) => setWard(e.target.value)} aria-label="Ward">
            <option value="all">All wards</option>
            {wards.map((w) => (
              <option key={w.code} value={w.code}>{w.code} · {w.name}</option>
            ))}
          </Select>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Button size="sm" onClick={apply}>
            <Filter className="size-3.5" /> Apply filters
          </Button>
          <Button size="sm" variant="ghost" onClick={reset}>Reset</Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {sorted.length === 0 ? (
          <EmptyState
            title="No cases match"
            description="Adjust the filters or clear them to see all cases."
            icon={<Siren className="size-6" />}
            action={<Button size="sm" variant="secondary" onClick={reset}>Clear filters</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-canvas)]">
                  {[
                    { key: "caseNumber", label: "Case" },
                    { key: null, label: "Category" },
                    { key: "status", label: "Status" },
                    { key: null, label: "Location" },
                    { key: null, label: "Destination" },
                    { key: null, label: "Ambulance" },
                    { key: null, label: "ETA" },
                    { key: "createdAt", label: "Created" },
                  ].map((col) => (
                    <th
                      key={col.label}
                      className={cn(
                        "px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-400)]",
                        col.key && "cursor-pointer select-none hover:text-[var(--color-plum)]",
                      )}
                      onClick={() => {
                        if (!col.key) return;
                        if (sortKey === col.key) setSortDir(sortDir === "asc" ? "desc" : "asc");
                        else { setSortKey(col.key as typeof sortKey); setSortDir("desc"); }
                      }}
                    >
                      {col.label}
                      {sortKey === col.key ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => {
                  const cat = categoryMeta(r.category);
                  return (
                    <tr key={r.id} className="border-b border-[var(--color-hairline)] last:border-0 hover:bg-[var(--color-lavender-soft)]">
                      <td className="px-3 py-2.5">
                        <Link href={`/case-tracking/${r.id}`} className="font-mono text-[12px] font-semibold text-[var(--color-plum)] hover:underline">
                          {r.caseNumber}
                        </Link>
                        {r.provenance === "simulated" && (
                          <span className="ml-1.5 text-[9.5px] uppercase tracking-wide text-[var(--color-plum-400)]">sim</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--color-plum-800)]">
                          <span className="size-2 rounded-full" style={{ background: cat.color }} />
                          {cat.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[12px] text-[var(--color-plum-800)]">
                        {CASE_STATUS_LABEL[r.status as CaseStatus] ?? r.status}
                      </td>
                      <td className="px-3 py-2.5 text-[11.5px] text-[var(--color-plum-600)]">
                        {r.wardCode ? `Ward ${r.wardCode}` : r.locality ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-[11.5px] text-[var(--color-plum-800)]">
                        {r.hospitalName ?? <span className="text-[var(--color-plum-400)]">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--color-plum-800)]">
                        {r.ambulanceCallSign ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-[11.5px] tnum text-[var(--color-plum-800)]">
                        {r.etaAt ? clockTime(r.etaAt) : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-[var(--color-plum-600)]">{dateTime(r.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
