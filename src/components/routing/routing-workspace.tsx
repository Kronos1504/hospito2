"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Droplets, MapPin, Plus, Route as RouteIcon, TrafficCone, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Label, Select, Textarea } from "@/components/ui";
import { EmergencyMap, type MapMarker } from "@/components/maps/emergency-map";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import { clockTime, cn, relativeTime } from "@/lib/utils";

type Hazard = {
  id: string;
  type: string;
  severity: string;
  title: string;
  description: string | null;
  lat: number | null;
  lon: number | null;
  radius: number;
  status: string;
  source: string;
  reportedBy: string | null;
  reportedAt: string;
  corridor: string | null;
  ward: string | null;
};

type Corridor = { key: string; name: string; lengthKm: number | null; geometry: [number, number][] | null };

const SEVERITY_META: Record<string, { fg: string; bg: string; label: string }> = {
  low: { fg: "#43866A", bg: "#E6F1EC", label: "Low" },
  moderate: { fg: "#D69A45", bg: "#FBF3E6", label: "Moderate" },
  high: { fg: "#C65B5B", bg: "#FBECEC", label: "High" },
  impassable: { fg: "#C65B5B", bg: "#FBECEC", label: "Impassable" },
};

const TYPE_ICON: Record<string, React.ElementType> = {
  waterlogging: Droplets,
  flooding: Droplets,
  road_closure: X,
  congestion: TrafficCone,
  accident: AlertTriangle,
  construction: TrafficCone,
  other: MapPin,
};

export function RoutingWorkspace({
  hazards,
  corridors,
  canReport,
  nowIso,
  trafficAware,
  conditions,
}: {
  hazards: Hazard[];
  corridors: Corridor[];
  canReport: boolean;
  nowIso: string;
  trafficAware: boolean;
  conditions?: {
    applied: boolean;
    notes: string[];
    peakLabel: string;
    weatherLabel: string;
    rainfallMm: number | null;
    source: string;
  } | null;
}) {
  const router = useRouter();
  const createHazard = useMutation(api.lifecycle.createHazard);
  const clearHazardMutation = useMutation(api.lifecycle.clearHazard);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [type, setType] = useState("waterlogging");
  const [severity, setSeverity] = useState("moderate");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [radius, setRadius] = useState("250");
  const [pin, setPin] = useState<{ lat: number; lon: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const now = new Date(nowIso).getTime();

  const markers: MapMarker[] = useMemo(() => {
    const out: MapMarker[] = hazards
      .filter((h) => h.lat !== null && h.lon !== null)
      .map((h) => ({
        id: h.id,
        lat: h.lat as number,
        lon: h.lon as number,
        kind: "hazard" as const,
        label: h.title,
        color: (SEVERITY_META[h.severity] ?? SEVERITY_META.moderate).fg,
        selected: selected === h.id,
        dimmed: h.status !== "active",
        onClick: () => setSelected(h.id),
      }));
    if (pin) {
      out.push({ id: "new-pin", lat: pin.lat, lon: pin.lon, kind: "incident", label: "New report", color: "#C65B5B" });
    }
    return out;
  }, [hazards, pin, selected]);

  const routes = useMemo(
    () =>
      corridors
        .filter((c) => c.geometry && c.geometry.length > 1)
        .map((c) => ({ id: c.key, coordinates: c.geometry as [number, number][], color: "#B78A9A", width: 3, dashed: true })),
    [corridors],
  );

  async function submitHazard() {
    if (!title.trim() || !pin) {
      toast.error("Give the hazard a title and click the map to place it.");
      return;
    }
    setBusy(true);
    try {
      await createHazard({
        hazardType: type,
        severity,
        title: title.trim(),
        description: description.trim() || undefined,
        lat: pin.lat,
        lon: pin.lon,
        affectedRadiusM: Number(radius) || 250,
      });
      toast.success("Hazard reported", { description: "Matching checks routes against active hazards. Impassable areas exclude affected routes." });
      setFormOpen(false);
      setTitle("");
      setDescription("");
      setPin(null);
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not report the hazard.");
    } finally {
      setBusy(false);
    }
  }

  async function clearHazard(id: string) {
    setBusy(true);
    try {
      await clearHazardMutation({ hazardId: id as never });
      toast.success("Hazard cleared");
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not clear the hazard.");
    } finally {
      setBusy(false);
    }
  }

  const active = hazards.filter((h) => h.status === "active");
  const liveCount = active.filter((h) => h.source === "tomtom").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-orange)]">
            Routing intelligence
          </p>
          <h1 className="text-h1 text-[var(--color-plum)]">Routes &amp; hazards</h1>
          <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
            {active.length} active hazards across the network.{" "}
            {trafficAware ? (
              <>ETAs use live traffic-aware road routing.</>
            ) : (
              <>
                ETAs come from the public road network (OSRM/Valhalla) and are <strong>not traffic-aware</strong> — no
                live traffic provider is configured.
              </>
            )}{" "}
            Routes intersecting an impassable circle are excluded. Moderate and high hazards add prototype allowances of 2 and 5 minutes. If no clear route is found, request manual verification.
          </p>
          {conditions && (
            <p className="mt-1.5 max-w-3xl text-[12px] leading-relaxed text-[var(--color-plum-400)]">
              ETA conditions: {conditions.notes.join(" · ")}
              {conditions.applied ? " — applied to matching ETAs as an estimate." : ""}
            </p>
          )}
        </div>
        {canReport && (
          <Button size="sm" onClick={() => setFormOpen((v) => !v)}>
            <Plus className="size-3.5" /> Report hazard
          </Button>
        )}
      </div>

      {formOpen && (
        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[13px] font-semibold text-[var(--color-plum)]">Report a road hazard</p>
              <p className="text-[11px] text-[var(--color-plum-400)]">
                Click the map to place it. Manual reports are labelled as manual, not verified.
              </p>
            </div>
            <button onClick={() => setFormOpen(false)} className="rounded-lg p-1.5 hover:bg-[var(--color-lavender-soft)]" aria-label="Close">
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <Label htmlFor="h-type">Type</Label>
              <Select id="h-type" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="waterlogging">Waterlogging</option>
                <option value="flooding">Flooding</option>
                <option value="road_closure">Road closure</option>
                <option value="congestion">Congestion</option>
                <option value="accident">Accident</option>
                <option value="construction">Construction</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="h-sev">Severity</Label>
              <Select id="h-sev" value={severity} onChange={(e) => setSeverity(e.target.value)}>
                <option value="low">Low</option>
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
                <option value="impassable">Impassable</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="h-radius">Affected radius (m)</Label>
              <Input id="h-radius" type="number" min={25} max={5000} value={radius} onChange={(e) => setRadius(e.target.value)} />
            </div>
            <div>
              <Label>Location</Label>
              <Input readOnly value={pin ? `${pin.lat.toFixed(5)}, ${pin.lon.toFixed(5)}` : "Click the map"} className="tnum bg-[var(--color-tile)]" />
            </div>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <div>
              <Label htmlFor="h-title">Title</Label>
              <Input id="h-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Hindmata underpass flooded" />
            </div>
            <div>
              <Label htmlFor="h-desc">Details</Label>
              <Textarea id="h-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-[44px]" placeholder="Water level, access notes" />
            </div>
          </div>
          <div className="mt-2">
            <Button size="sm" onClick={submitHazard} loading={busy}>Record hazard</Button>
          </div>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader
            title="Hazard map"
            subtitle="Arterial corridors shown as dashed lines (real OSM geometry)"
            action={
              <Badge fg={trafficAware ? "#43866A" : "#D69A45"} bg={trafficAware ? "#E6F1EC" : "#FBF3E6"}>
                {trafficAware
                  ? liveCount > 0
                    ? `Live traffic-aware routing · ${liveCount} TomTom incidents`
                    : "Live traffic-aware routing"
                  : "No live traffic feed"}
              </Badge>
            }
          />
          <EmergencyMap
            markers={markers}
            routes={routes}
            className="h-[460px] w-full rounded-none border-0 border-t border-[var(--color-hairline)]"
            onMapClick={(lat, lon) => {
              if (formOpen) setPin({ lat, lon });
            }}
          />
          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--color-hairline)] px-4 py-2.5">
            {Object.entries(SEVERITY_META).map(([k, v]) => (
              <span key={k} className="inline-flex items-center gap-1.5 text-[10.5px] text-[var(--color-plum-600)]">
                <span className="size-2 rounded-full" style={{ background: v.fg }} /> {v.label}
              </span>
            ))}
            <span className="ml-auto text-[10.5px] text-[var(--color-plum-400)]">
              {formOpen ? "Click the map to place the new hazard" : "Enable “Report hazard” to place a pin"}
            </span>
          </div>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardHeader title="Active hazards" subtitle={`${active.length} active · checked during matching`} />
            <div className="max-h-[300px] overflow-y-auto px-2 pb-3">
              {active.length === 0 ? (
                <EmptyState title="No active hazards" description="Report a hazard to include it in route checks." icon={<RouteIcon className="size-6" />} />
              ) : (
                <ul className="space-y-1">
                  {active.map((h) => {
                    const Icon = TYPE_ICON[h.type] ?? MapPin;
                    const meta = SEVERITY_META[h.severity] ?? SEVERITY_META.moderate;
                    return (
                      <li key={h.id}>
                        <button
                          onClick={() => setSelected(h.id)}
                          className={cn(
                            "w-full rounded-[var(--radius-tile)] px-2.5 py-2 text-left",
                            selected === h.id ? "bg-[var(--color-lavender-soft)]" : "hover:bg-[var(--color-canvas)]",
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--color-plum)]">
                                <Icon className="size-3.5" /> {h.title}
                              </p>
                              <p className="text-[10.5px] text-[var(--color-plum-600)]">
                                {h.type.replace(/_/g, " ")} · radius {h.radius} m · {relativeTime(h.reportedAt, now)}
                              </p>
                            </div>
                            <Badge fg={meta.fg} bg={meta.bg}>{meta.label}</Badge>
                          </div>
                          {h.description && <p className="mt-0.5 text-[10.5px] text-[var(--color-plum-400)]">{h.description}</p>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Arterial corridors" subtitle="Named OSM corridors loaded into PostGIS" />
            <div className="px-4 pb-4">
              <ul className="space-y-1">
                {corridors.map((c) => (
                  <li key={c.key} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 odd:bg-[var(--color-canvas)]">
                    <span className="text-[11.5px] text-[var(--color-plum-800)]">{c.name}</span>
                    <span className="text-[10.5px] tnum text-[var(--color-plum-400)]">
                      {c.lengthKm ? `${c.lengthKm} km` : "geometry pending"}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[10.5px] leading-relaxed text-[var(--color-plum-400)]">
                Corridor geometry is real OpenStreetMap data. Where a corridor&apos;s full alignment has not been
                loaded, it is marked pending rather than drawn approximately.
              </p>
            </div>
          </Card>

          {selected && (
            <Card className="p-4">
              {(() => {
                const h = hazards.find((x) => x.id === selected);
                if (!h) return null;
                return (
                  <>
                    <p className="text-[12.5px] font-semibold text-[var(--color-plum)]">{h.title}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-plum-600)]">
                      {h.type.replace(/_/g, " ")} · {h.severity} · reported {clockTime(h.reportedAt)} by {h.reportedBy ?? "unknown"}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--color-plum-400)]">
                      Source: {h.source} · status {h.status}
                    </p>
                    {canReport && h.status === "active" && h.source !== "tomtom" && (
                      <Button size="sm" variant="secondary" className="mt-2" onClick={() => clearHazard(h.id)} loading={busy}>
                        Mark cleared
                      </Button>
                    )}
                  </>
                );
              })()}
            </Card>
          )}
        </div>
      </div>

      {pending && <p className="text-[11px] text-[var(--color-plum-400)]">Refreshing…</p>}
    </div>
  );
}
