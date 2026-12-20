"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LocateFixed, Minus, Plus } from "lucide-react";

import {
  AMBULANCE_STATUS_META,
  HOSPITAL_STATUS_META,
  MUMBAI_VIEW_BOUNDS,
  type HospitalStatus,
  type PublicAmbulance,
  type PublicEmergency,
  type PublicHospital,
} from "@/lib/public-dashboard";
import { cn } from "@/lib/utils";

export type MapSelection = { kind: "hospital" | "ambulance" | "emergency"; id: string } | null;

export type MapKindFilter = { hospital: boolean; ambulance: boolean; emergency: boolean };

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

/** Navy recolour applied to the OpenFreeMap dark basemap after load. */
const RECOLOR: Array<["background-color" | "fill-color" | "line-color" | "text-color", string, string]> = [
  ["background-color", "background", "#071224"],
  ["fill-color", "water", "#0b2545"],
  ["line-color", "waterway", "#0b2545"],
  ["fill-color", "landcover_wood", "#0b2136"],
  ["fill-color", "landuse_park", "#0b2136"],
  ["fill-color", "landuse_residential", "#0a1a2f"],
  ["fill-color", "building", "#0a1a30"],
  ["line-color", "highway_path", "#16304f"],
  ["line-color", "highway_minor", "#16304f"],
  ["line-color", "highway_major_casing", "rgba(37,99,235,0.28)"],
  ["line-color", "highway_major_inner", "#1c3c66"],
  ["line-color", "highway_major_subtle", "#1c3c66"],
  ["line-color", "highway_motorway_casing", "rgba(59,130,246,0.35)"],
  ["line-color", "highway_motorway_inner", "#2b5c96"],
  ["line-color", "highway_motorway_subtle", "#1c3c66"],
  ["line-color", "railway", "#16304f"],
  ["line-color", "railway_minor", "#16304f"],
  ["line-color", "railway_transit", "#16304f"],
  ["text-color", "place_other", "#7f9cc4"],
  ["text-color", "place_suburb", "#7f9cc4"],
  ["text-color", "place_town", "#7f9cc4"],
  ["text-color", "place_city", "#9fb8da"],
  ["text-color", "place_city_large", "#9fb8da"],
  ["text-color", "water_name", "#3f6fa8"],
  ["text-color", "highway_name_other", "#5f7fa8"],
  ["text-color", "highway_name_motorway", "#5f7fa8"],
];

const svgOpen = (size: number, stroke: number) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`;
const PLUS_SVG = `${svgOpen(14, 2.8)}<path d="M5 12h14"/><path d="M12 5v14"/></svg>`;
const AMBULANCE_SVG = `${svgOpen(15, 2)}<path d="M10 10H6"/><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.28a1 1 0 0 0-.684-.948l-1.923-.641a1 1 0 0 1-.578-.502l-1.539-3.076A1 1 0 0 0 16.382 8H14"/><path d="M8 8v4"/><path d="M9 18h6"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>`;
const SIREN_SVG = `${svgOpen(15, 2.2)}<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/></svg>`;

type MarkerKind = "hospital" | "ambulance" | "emergency";
type MarkerSpec = {
  key: string;
  kind: MarkerKind;
  id: string;
  lat: number;
  lon: number;
  label: string;
  html: string;
};
type MarkerEntry = { marker: maplibregl.Marker; el: HTMLButtonElement; kind: MarkerKind; id: string };

export function NetworkMap({
  hospitals,
  ambulances,
  emergencies,
  showKinds,
  statusFilter,
  selection,
  onSelect,
  className,
  showLegend = true,
}: {
  hospitals: PublicHospital[];
  ambulances: PublicAmbulance[];
  emergencies: PublicEmergency[];
  showKinds?: MapKindFilter;
  statusFilter?: Record<HospitalStatus, boolean>;
  selection: MapSelection;
  onSelect: (selection: MapSelection) => void;
  className?: string;
  showLegend?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Map<string, MarkerEntry>>(new Map());
  const specsRef = useRef<MarkerSpec[]>([]);
  const onSelectRef = useRef(onSelect);
  const selectionRef = useRef(selection);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelect;
    selectionRef.current = selection;
  }, [onSelect, selection]);

  // Init map once. Creation is deferred a tick so React StrictMode's
  // mount → cleanup → mount cycle does not create and immediately tear down a
  // MapLibre instance (its shared worker pool can wedge when that happens).
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    let map: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const markers = markersRef.current;

    const timer = window.setTimeout(() => {
      if (mapRef.current) return;
      maplibregl.setWorkerUrl(
        new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString(),
      );
      const instance = new maplibregl.Map({
        container,
        style: STYLE_URL,
        center: [72.955, 19.075],
        zoom: 10.2,
        minZoom: 9,
        maxZoom: 16,
        attributionControl: false,
        maxBounds: [
          [72.45, 18.62],
          [73.45, 19.62],
        ],
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
      map = instance;
      mapRef.current = instance;
      instance.touchZoomRotate?.disableRotation?.();
      instance.keyboard?.disableRotation?.();

      // "style.load" fires as soon as the basemap style is ready, even while
      // tiles are still streaming in (the later "load" event can lag behind
      // when a second map shares MapLibre's worker pool). Markers and controls
      // only need the style, so ready is set here.
      let styleReady = false;
      instance.on("style.load", () => {
        styleReady = true;
        for (const [prop, layer, value] of RECOLOR) {
          if (instance.getLayer(layer)) {
            try {
              instance.setPaintProperty(layer, prop, value);
            } catch {
              // Basemap style changed upstream; keep the default layer paint.
            }
          }
        }
        instance.fitBounds(MUMBAI_VIEW_BOUNDS, { padding: 18, duration: 0 });
        setReady(true);
      });
      instance.on("error", () => {
        if (!styleReady) setFailed(true);
      });
      // The dark basemap style references a "wood-pattern" sprite image it does
      // not ship; a transparent 1×1 stand-in keeps the layer's navy fill colour
      // and silences the missing-image warning.
      instance.on("styleimagemissing", (e) => {
        if (e.id === "wood-pattern" && !instance.hasImage(e.id)) {
          instance.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
        }
      });
      instance.on("click", () => onSelectRef.current(null));

      resizeObserver = new ResizeObserver(() => instance.resize());
      resizeObserver.observe(container);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      resizeObserver?.disconnect();
      if (map) {
        for (const entry of markers.values()) entry.marker.remove();
        markers.clear();
        map.remove();
        if (mapRef.current === map) mapRef.current = null;
      }
    };
  }, []);

  // Build / sync markers whenever data or filters change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    const kinds = showKinds ?? { hospital: true, ambulance: true, emergency: true };
    const statuses = statusFilter ?? { ready: true, limited: true, unavailable: true, unknown: true };
    const specs: MarkerSpec[] = [];

    if (kinds.hospital) {
      for (const h of hospitals) {
        if (!statuses[h.status]) continue;
        const color = HOSPITAL_STATUS_META[h.status].color;
        specs.push({
          key: `hospital:${h.id}`,
          kind: "hospital",
          id: h.id,
          lat: h.lat,
          lon: h.lon,
          label: `Hospital: ${h.displayName} — ${h.statusLabel}`,
          html: `<span class="gh-marker__pin" style="background:${color}">${PLUS_SVG}</span>`,
        });
      }
    }
    if (kinds.ambulance) {
      for (const a of ambulances) {
        const dot = AMBULANCE_STATUS_META[a.status].color;
        specs.push({
          key: `ambulance:${a.id}`,
          kind: "ambulance",
          id: a.id,
          lat: a.lat,
          lon: a.lon,
          label: `Ambulance ${a.code} — ${a.statusLabel}`,
          html: `<span class="gh-marker__pin">${AMBULANCE_SVG}</span><span class="gh-marker__dot" style="background:${dot}"></span>`,
        });
      }
    }
    if (kinds.emergency) {
      for (const e of emergencies) {
        specs.push({
          key: `emergency:${e.id}`,
          kind: "emergency",
          id: e.id,
          lat: e.lat,
          lon: e.lon,
          label: `Emergency ${e.ref}: ${e.categoryLabel} — ${e.severityLabel}`,
          html: `${e.severity === "critical" ? '<span class="gh-marker__pulse"></span>' : ""}<span class="gh-marker__pin">${SIREN_SVG}</span>`,
        });
      }
    }
    specsRef.current = specs;

    const seen = new Set<string>();
    for (const s of specs) {
      seen.add(s.key);
      let entry = markersRef.current.get(s.key);
      if (!entry) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = `gh-marker gh-marker--${s.kind}`;
        el.setAttribute("aria-label", s.label);
        el.innerHTML = s.html;
        const { kind, id } = s;
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onSelectRef.current({ kind, id });
        });
        const marker = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([s.lon, s.lat])
          .addTo(map);
        entry = { marker, el, kind, id };
        markersRef.current.set(s.key, entry);
      }
      const isSelected = selectionRef.current?.kind === s.kind && selectionRef.current.id === s.id;
      entry.el.classList.toggle("is-selected", isSelected);
      entry.el.style.zIndex = isSelected ? "9" : s.kind === "emergency" ? "5" : s.kind === "ambulance" ? "4" : "2";
    }
    for (const [key, entry] of markersRef.current) {
      if (!seen.has(key)) {
        entry.marker.remove();
        markersRef.current.delete(key);
      }
    }
  }, [hospitals, ambulances, emergencies, showKinds, statusFilter, ready]);

  // Selection styling + gentle pan to the selected marker.
  useEffect(() => {
    for (const entry of markersRef.current.values()) {
      const isSelected = selection?.kind === entry.kind && selection.id === entry.id;
      entry.el.classList.toggle("is-selected", isSelected);
      entry.el.style.zIndex = isSelected ? "9" : entry.kind === "emergency" ? "5" : entry.kind === "ambulance" ? "4" : "2";
    }
    const map = mapRef.current;
    if (!selection || !ready || !map) return;
    const target = specsRef.current.find((s) => s.kind === selection.kind && s.id === selection.id);
    if (target) map.easeTo({ center: [target.lon, target.lat], duration: 450 });
  }, [selection, ready]);

  const resetView = () => mapRef.current?.fitBounds(MUMBAI_VIEW_BOUNDS, { padding: 18, duration: 500 });

  return (
    <div className={cn("relative overflow-hidden bg-[#071224]", className)}>
      <div ref={containerRef} className="h-full w-full" />

      {!ready && !failed && (
        <div className="absolute inset-0 grid place-items-center bg-[#071224]">
          <p className="text-[12.5px] font-medium text-slate-400">Loading Mumbai map…</p>
        </div>
      )}
      {failed && !ready && (
        <div className="absolute inset-0 grid place-items-center bg-[#071224] px-6 text-center">
          <p className="max-w-xs text-[12px] leading-relaxed text-slate-400">
            Basemap tiles are unavailable right now. Map markers still reflect the latest network snapshot.
          </p>
        </div>
      )}

      {/* Zoom + reset controls */}
      <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          aria-label="Zoom in"
          className="grid size-9 place-items-center rounded-lg border border-white/10 bg-[#0a1c38]/90 text-slate-200 backdrop-blur transition-colors hover:bg-[#143259] hover:text-white"
        >
          <Plus className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          aria-label="Zoom out"
          className="grid size-9 place-items-center rounded-lg border border-white/10 bg-[#0a1c38]/90 text-slate-200 backdrop-blur transition-colors hover:bg-[#143259] hover:text-white"
        >
          <Minus className="size-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          aria-label="Reset map view to Mumbai"
          className="grid size-9 place-items-center rounded-lg border border-white/10 bg-[#0a1c38]/90 text-slate-200 backdrop-blur transition-colors hover:bg-[#143259] hover:text-white"
        >
          <LocateFixed className="size-4" />
        </button>
      </div>

      {/* Legend */}
      {showLegend && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 max-w-[calc(100%-68px)] rounded-xl border border-white/[0.08] bg-[#06142b]/90 px-3 py-2.5 backdrop-blur">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10.5px] font-medium text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <span className="grid size-4 place-items-center rounded-full bg-[#22c55e] text-white [&_svg]:size-2.5">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="M12 5v14" />
                </svg>
              </span>
              Hospital
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="grid size-4 place-items-center rounded-full bg-[#3b82f6] text-white [&_svg]:size-2.5">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10 10H6" />
                  <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                  <path d="M19 18h2a1 1 0 0 0 1-1v-3.28a1 1 0 0 0-.684-.948l-1.923-.641a1 1 0 0 1-.578-.502l-1.539-3.076A1 1 0 0 0 16.382 8H14" />
                  <path d="M8 8v4" />
                  <path d="M9 18h6" />
                  <circle cx="17" cy="18" r="2" />
                  <circle cx="7" cy="18" r="2" />
                </svg>
              </span>
              Ambulance
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="grid size-4 place-items-center rounded-full bg-[#ef4444] text-white [&_svg]:size-2.5">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 18v-6a5 5 0 1 1 10 0v6" />
                  <path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z" />
                  <path d="M21 12h1" />
                  <path d="M2 12h1" />
                  <path d="M12 2v1" />
                </svg>
              </span>
              Emergency
            </span>
          </div>
          <div className="mt-1.5 hidden flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400 sm:flex">
            {(["ready", "limited", "unavailable", "unknown"] as const).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full" style={{ background: HOSPITAL_STATUS_META[s].color }} />
                {HOSPITAL_STATUS_META[s].label}
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-[9px] leading-none text-slate-500">© OpenStreetMap · OpenFreeMap · Simulated demo data</p>
        </div>
      )}

      <style jsx global>{`
        .gh-marker {
          display: grid;
          place-items: center;
          padding: 0;
          border: 0;
          background: transparent;
          cursor: pointer;
        }
        .gh-marker__pin {
          display: grid;
          place-items: center;
          border-radius: 999px;
          border: 2px solid rgba(255, 255, 255, 0.92);
          color: #fff;
          box-shadow: 0 3px 10px rgba(0, 0, 0, 0.55);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .gh-marker--hospital .gh-marker__pin {
          width: 22px;
          height: 22px;
        }
        .gh-marker--ambulance .gh-marker__pin {
          width: 26px;
          height: 26px;
          background: linear-gradient(180deg, #3b82f6, #2563eb);
        }
        .gh-marker--emergency .gh-marker__pin {
          width: 30px;
          height: 30px;
          background: linear-gradient(180deg, #f43f5e, #dc2626);
        }
        .gh-marker:hover .gh-marker__pin {
          transform: scale(1.14);
        }
        .gh-marker.is-selected .gh-marker__pin {
          transform: scale(1.22);
          box-shadow: 0 0 0 4px rgba(96, 165, 250, 0.45), 0 4px 12px rgba(0, 0, 0, 0.6);
        }
        .gh-marker__dot {
          position: absolute;
          right: -3px;
          bottom: -3px;
          width: 10px;
          height: 10px;
          border-radius: 999px;
          border: 2px solid #071224;
        }
        .gh-marker__pulse {
          position: absolute;
          inset: -9px;
          border-radius: 999px;
          border: 2px solid rgba(244, 63, 94, 0.7);
          animation: gh-marker-pulse 2.2s ease-out infinite;
          pointer-events: none;
        }
        @keyframes gh-marker-pulse {
          0% {
            transform: scale(0.65);
            opacity: 0.85;
          }
          100% {
            transform: scale(1.85);
            opacity: 0;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .gh-marker__pulse {
            animation: none;
            opacity: 0.5;
          }
        }
        .maplibregl-canvas:focus {
          outline: none;
        }
      `}</style>
    </div>
  );
}
