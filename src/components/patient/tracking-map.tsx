"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LocateFixed, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";
const ROUTE_SOURCE = "gh-patient-route";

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
];

const svgOpen = (size: number, stroke: number) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`;
const PIN_SVG = `${svgOpen(15, 2.2)}<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>`;
const AMBULANCE_SVG = `${svgOpen(15, 2)}<path d="M10 10H6"/><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.28a1 1 0 0 0-.684-.948l-1.923-.641a1 1 0 0 1-.578-.502l-1.539-3.076A1 1 0 0 0 16.382 8H14"/><path d="M8 8v4"/><path d="M9 18h6"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>`;
const PLUS_SVG = `${svgOpen(14, 3)}<path d="M5 12h14"/><path d="M12 5v14"/></svg>`;

export type TrackingMapProps = {
  patient: { lat: number; lon: number };
  ambulance: { lat: number; lon: number } | null;
  hospital: { lat: number; lon: number } | null;
  route: [number, number][];
  simulated: boolean;
  /** Ask the map to refocus; changing `nonce` re-triggers the focus. */
  focus?: { target: "all" | "hospital" | "patient"; nonce: number };
  className?: string;
};

type Point = { lat: number; lon: number };

export function TrackingMap({
  patient,
  ambulance,
  hospital,
  route,
  simulated,
  focus,
  className,
}: TrackingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const patientMarker = useRef<maplibregl.Marker | null>(null);
  const ambMarker = useRef<maplibregl.Marker | null>(null);
  const hospMarker = useRef<maplibregl.Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const latest = useRef({ patient, ambulance, hospital, route });
  useEffect(() => {
    latest.current = { patient, ambulance, hospital, route };
  }, [patient, ambulance, hospital, route]);

  const routeData = (points: [number, number][]) => ({
    type: "Feature" as const,
    properties: {},
    geometry: { type: "LineString" as const, coordinates: points.length > 1 ? points : [] },
  });

  // Init map once (deferred to avoid StrictMode double init).
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    let map: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const timer = window.setTimeout(() => {
      if (mapRef.current) return;
      maplibregl.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
      const instance = new maplibregl.Map({
        container,
        style: STYLE_URL,
        center: [latest.current.patient.lon, latest.current.patient.lat],
        zoom: 12.4,
        minZoom: 8.5,
        maxZoom: 17,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
      map = instance;
      mapRef.current = instance;
      instance.touchZoomRotate?.disableRotation?.();
      instance.keyboard?.disableRotation?.();

      let styleReady = false;
      instance.on("style.load", () => {
        styleReady = true;
        for (const [prop, layer, value] of RECOLOR) {
          if (instance.getLayer(layer)) {
            try {
              instance.setPaintProperty(layer, prop, value);
            } catch {
              // Basemap style changed upstream; keep the default paint.
            }
          }
        }
        if (!instance.getSource(ROUTE_SOURCE)) {
          instance.addSource(ROUTE_SOURCE, {
            type: "geojson",
            data: routeData(latest.current.route),
          });
          instance.addLayer({
            id: "gh-route-glow",
            type: "line",
            source: ROUTE_SOURCE,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#2563eb", "line-width": 9, "line-opacity": 0.28, "line-blur": 1.2 },
          });
          instance.addLayer({
            id: "gh-route-core",
            type: "line",
            source: ROUTE_SOURCE,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#60a5fa", "line-width": 3.6, "line-opacity": 0.95 },
          });
        }
        setReady(true);
      });
      instance.on("error", () => {
        if (!styleReady) setFailed(true);
      });
      instance.on("styleimagemissing", (e) => {
        if (e.id === "wood-pattern" && !instance.hasImage(e.id)) {
          instance.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
        }
      });

      resizeObserver = new ResizeObserver(() => instance.resize());
      resizeObserver.observe(container);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      resizeObserver?.disconnect();
      for (const ref of [patientMarker, ambMarker, hospMarker]) {
        ref.current?.remove();
        ref.current = null;
      }
      if (map) {
        map.remove();
        if (mapRef.current === map) mapRef.current = null;
      }
      setReady(false);
    };
  }, []);

  const fitAll = (map: MapLibreMap, points: Point[]) => {
    if (!points.length) return;
    const lons = points.map((p) => p.lon);
    const lats = points.map((p) => p.lat);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    // Avoid degenerate bounds when every point is the same.
    const padLon = Math.max((maxLon - minLon) * 0.25, 0.012);
    const padLat = Math.max((maxLat - minLat) * 0.25, 0.012);
    map.fitBounds(
      [
        [minLon - padLon, minLat - padLat],
        [maxLon + padLon, maxLat + padLat],
      ],
      { padding: 44, duration: 700, maxZoom: 14.5 },
    );
  };

  // Route geometry.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource(ROUTE_SOURCE) as GeoJSONSource | undefined;
    source?.setData(routeData(route));
  }, [route, ready]);

  // Markers: create once, then move with each update.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    if (!patientMarker.current) {
      const el = document.createElement("div");
      el.className = "gh-pat-marker gh-pat-marker--patient";
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", "Your location");
      el.innerHTML = `<span class="gh-pat-marker__pulse"></span><span class="gh-pat-marker__pin">${PIN_SVG}</span>`;
      patientMarker.current = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([patient.lon, patient.lat])
        .addTo(map);
    } else {
      patientMarker.current.setLngLat([patient.lon, patient.lat]);
    }

    if (ambulance) {
      if (!ambMarker.current) {
        const el = document.createElement("div");
        el.className = "gh-pat-marker gh-pat-marker--ambulance";
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", "Ambulance (simulated GPS position)");
        el.innerHTML = `<span class="gh-pat-marker__pin">${AMBULANCE_SVG}</span>`;
        ambMarker.current = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([ambulance.lon, ambulance.lat])
          .addTo(map);
      } else {
        ambMarker.current.setLngLat([ambulance.lon, ambulance.lat]);
      }
    }

    if (hospital) {
      if (!hospMarker.current) {
        const el = document.createElement("div");
        el.className = "gh-pat-marker gh-pat-marker--hospital";
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", "Receiving hospital");
        el.innerHTML = `<span class="gh-pat-marker__pin">${PLUS_SVG}</span>`;
        hospMarker.current = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([hospital.lon, hospital.lat])
          .addTo(map);
      } else {
        hospMarker.current.setLngLat([hospital.lon, hospital.lat]);
      }
    } else if (hospMarker.current) {
      hospMarker.current.remove();
      hospMarker.current = null;
    }
  }, [patient, ambulance, hospital, ready]);

  // Fit the view when the emergency is first tracked or the destination changes.
  const hospitalKey = hospital ? `${hospital.lat.toFixed(3)},${hospital.lon.toFixed(3)}` : "";
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const pts: Point[] = [patient];
    if (ambulance) pts.push(ambulance);
    if (hospital) pts.push(hospital);
    fitAll(map, pts);
    // Only refit when the destination or pickup point changes, not every GPS tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, hospitalKey, patient.lat, patient.lon]);

  // Explicit refocus requests ("View hospital on map", etc.).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !focus) return;
    if (focus.target === "hospital" && hospital) {
      map.easeTo({ center: [hospital.lon, hospital.lat], zoom: 14.2, duration: 700 });
    } else if (focus.target === "patient") {
      map.easeTo({ center: [patient.lon, patient.lat], zoom: 14.2, duration: 700 });
    } else {
      const pts: Point[] = [patient];
      if (ambulance) pts.push(ambulance);
      if (hospital) pts.push(hospital);
      fitAll(map, pts);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce, ready]);

  return (
    <div className={cn("relative overflow-hidden rounded-xl border border-[#1c3a63]/70 bg-[#071224]", className)}>
      <div ref={containerRef} className="h-full w-full" />

      {!ready && !failed && (
        <div className="absolute inset-0 grid place-items-center bg-[#071224]">
          <p className="text-[12px] font-medium text-slate-400">Loading live tracking map…</p>
        </div>
      )}
      {failed && !ready && (
        <div className="absolute inset-0 grid place-items-center bg-[#071224] px-6 text-center">
          <p className="max-w-xs text-[12px] leading-relaxed text-slate-400">
            Basemap tiles are unavailable right now. Ambulance position, ETA and status still update below.
          </p>
        </div>
      )}

      {/* Legend */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-xl border border-white/10 bg-[#06142b]/90 px-3 py-2.5 backdrop-blur">
        <ul className="space-y-1.5 text-[10.5px] font-medium text-slate-200">
          <li className="flex items-center gap-2">
            <span className="grid size-4 place-items-center rounded-full bg-[#f43f5e] text-white [&_svg]:size-2.5">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="6" /></svg>
            </span>
            Your location
          </li>
          <li className="flex items-center gap-2">
            <span className="grid size-4 place-items-center rounded-full bg-[#3b82f6] text-white [&_svg]:size-2.5">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M10 10H6" /><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.28a1 1 0 0 0-.684-.948l-1.923-.641a1 1 0 0 1-.578-.502l-1.539-3.076A1 1 0 0 0 16.382 8H14" /><path d="M9 18h6" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" />
              </svg>
            </span>
            Ambulance {simulated && <span className="text-slate-500">(sim)</span>}
          </li>
          <li className="flex items-center gap-2">
            <span className="grid size-4 place-items-center rounded-full bg-[#22c55e] text-white [&_svg]:size-2.5">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true">
                <path d="M5 12h14" /><path d="M12 5v14" />
              </svg>
            </span>
            Hospital destination
          </li>
        </ul>
      </div>

      {/* Zoom controls */}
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
          onClick={() => {
            const map = mapRef.current;
            if (!map) return;
            const pts: Point[] = [latest.current.patient];
            if (latest.current.ambulance) pts.push(latest.current.ambulance);
            if (latest.current.hospital) pts.push(latest.current.hospital);
            fitAll(map, pts);
          }}
          aria-label="Fit map to emergency route"
          className="grid size-9 place-items-center rounded-lg border border-white/10 bg-[#0a1c38]/90 text-slate-200 backdrop-blur transition-colors hover:bg-[#143259] hover:text-white"
        >
          <LocateFixed className="size-4" />
        </button>
      </div>

      <p className="pointer-events-none absolute bottom-2.5 left-3 z-10 text-[9px] leading-none text-slate-400">
        © OpenStreetMap · OpenFreeMap {simulated ? "· Simulated GPS movement" : ""}
      </p>

      <style jsx global>{`
        .gh-pat-marker {
          position: relative;
          display: grid;
          place-items: center;
        }
        .gh-pat-marker__pin {
          display: grid;
          place-items: center;
          width: 32px;
          height: 32px;
          border-radius: 999px;
          border: 2px solid rgba(255, 255, 255, 0.94);
          color: #fff;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.6);
        }
        .gh-pat-marker--patient .gh-pat-marker__pin {
          background: linear-gradient(180deg, #fb7185, #e11d48);
        }
        .gh-pat-marker--ambulance .gh-pat-marker__pin {
          width: 36px;
          height: 36px;
          background: linear-gradient(180deg, #60a5fa, #2563eb);
          box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.28), 0 4px 14px rgba(0, 0, 0, 0.6);
        }
        .gh-pat-marker--hospital .gh-pat-marker__pin {
          background: linear-gradient(180deg, #4ade80, #16a34a);
        }
        .gh-pat-marker__pulse {
          position: absolute;
          inset: -9px;
          border-radius: 999px;
          border: 2px solid rgba(244, 63, 94, 0.75);
          animation: gh-pat-pulse 2s ease-out infinite;
          pointer-events: none;
        }
        @keyframes gh-pat-pulse {
          0% {
            transform: scale(0.6);
            opacity: 0.9;
          }
          100% {
            transform: scale(1.9);
            opacity: 0;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .gh-pat-marker__pulse {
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
