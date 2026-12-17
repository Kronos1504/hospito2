"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MapLibreMap, LngLatLike, MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { MUMBAI_CENTER, MUMBAI_ZOOM } from "@/lib/domain";
import { cn } from "@/lib/utils";

/**
 * Real OpenStreetMap basemap (OpenFreeMap positron style, no API key).
 * Markers and routes are drawn as GeoJSON sources so they update cheaply.
 */

export type MapMarker = {
  id: string;
  lat: number;
  lon: number;
  kind: "hospital" | "ambulance" | "incident" | "hazard";
  label: string;
  sublabel?: string;
  color: string;
  selected?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
};

export type MapRoute = {
  id: string;
  coordinates: [number, number][];
  color: string;
  dashed?: boolean;
  width?: number;
};

export type MapPolygon = {
  id: string;
  coordinates: [number, number][];
  color: string;
  fillOpacity?: number;
};

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

export function EmergencyMap({
  markers = [],
  routes = [],
  polygons = [],
  center,
  zoom,
  className,
  onMapClick,
  showWards = false,
  wardGeojson,
  fitTo,
}: {
  markers?: MapMarker[];
  routes?: MapRoute[];
  polygons?: MapPolygon[];
  center?: [number, number];
  zoom?: number;
  className?: string;
  onMapClick?: (lat: number, lon: number) => void;
  showWards?: boolean;
  wardGeojson?: GeoJSON.FeatureCollection;
  fitTo?: [number, number][];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Record<string, maplibregl.Marker>>({});
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const clickRef = useRef(onMapClick);
  useEffect(() => {
    clickRef.current = onMapClick;
  }, [onMapClick]);

  // Marker click handlers change between renders; route clicks through this ref.
  const markerClickRef = useRef<Record<string, (() => void) | undefined>>({});
  useEffect(() => {
    markerClickRef.current = Object.fromEntries(
      markers.map((m) => [m.id, m.onClick]),
    );
  }, [markers]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    // MapLibre spawns a worker; give it an explicit same-origin URL so the
    // bundler does not hand back an HTML fallback.
    maplibregl.setWorkerUrl(
      new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString(),
    );
    const map = new maplibregl.Map({
      container,
      style: STYLE_URL,
      center: (center ?? MUMBAI_CENTER) as LngLatLike,
      zoom: zoom ?? MUMBAI_ZOOM,
      attributionControl: { compact: true },
      maxBounds: [
        [72.55, 18.75],
        [73.35, 19.45],
      ],
    });
    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

    map.on("load", () => {
      setReady(true);
      // Live traffic flow (server-proxied; transparent tile when unconfigured).
      map.addSource("traffic-flow", {
        type: "raster",
        tiles: [`${window.location.origin}/api/traffic/flow/{z}/{x}/{y}`],
        tileSize: 256,
        maxzoom: 18,
        attribution: "Traffic © TomTom",
      });
      map.addLayer({
        id: "traffic-flow",
        type: "raster",
        source: "traffic-flow",
        paint: { "raster-opacity": 0.5 },
      });
      // Reachable-range areas (optional)
      map.addSource("areas", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "areas-fill",
        type: "fill",
        source: "areas",
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": ["coalesce", ["get", "fillOpacity"], 0.12],
        },
      });
      map.addLayer({
        id: "areas-line",
        type: "line",
        source: "areas",
        paint: { "line-color": ["get", "color"], "line-width": 1.5, "line-dasharray": [4, 2] },
      });
      // Route layer
      map.addSource("routes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "routes-line",
        type: "line",
        source: "routes",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["coalesce", ["get", "width"], 4],
          "line-dasharray": ["case", ["get", "dashed"], ["literal", [2, 1.6]], ["literal", [1]]],
          "line-opacity": 0.95,
        },
      });
      // Ward boundaries (optional)
      map.addSource("wards", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "wards-line",
        type: "line",
        source: "wards",
        paint: { "line-color": "#252B35", "line-width": 1, "line-opacity": 0.18 },
      });
    });

    map.on("error", () => setFailed(true));
    map.on("click", (e: MapMouseEvent) => {
      clickRef.current?.(e.lngLat.lat, e.lngLat.lng);
    });

    // MapLibre overrides the container position, so track size changes here.
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      Object.values(markersRef.current).forEach((m) => m.remove());
      markersRef.current = {};
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    const seen = new Set<string>();
    for (const m of markers) {
      seen.add(m.id);
      const existing = markersRef.current[m.id];
      if (existing) {
        existing.setLngLat([m.lon, m.lat]);
        const el = existing.getElement();
        el.style.opacity = m.dimmed ? "0.4" : "1";
        el.style.zIndex = m.selected ? "5" : "1";
        el.dataset.selected = m.selected ? "true" : "false";
        el.setAttribute("aria-label", m.label);
        const dot = el.querySelector<HTMLSpanElement>("[data-marker-dot]");
        if (dot) {
          dot.style.background = m.color;
          dot.style.width = `${m.kind === "hospital" ? 14 : 12}px`;
          dot.style.height = `${m.kind === "hospital" ? 14 : 12}px`;
          dot.style.borderRadius = m.kind === "hospital" ? "4px" : "999px";
          dot.dataset.kind = m.kind;
        }
        const ring = el.querySelector<HTMLSpanElement>("[data-marker-ring]");
        if (ring) ring.style.borderColor = m.color;
        const label = el.querySelector<HTMLSpanElement>("[data-marker-label]");
        if (label) label.textContent = m.label;
        continue;
      }

      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", m.label);
      el.style.cssText = `
        display:flex;align-items:center;gap:6px;border:0;background:transparent;padding:0;cursor:pointer;
        transform:translate(-50%,-50%);position:relative;
      `;
      const dot = document.createElement("span");
      dot.dataset.markerDot = "true";
      dot.dataset.kind = m.kind;
      dot.style.cssText = `
        width:${m.kind === "hospital" ? 14 : 12}px;height:${m.kind === "hospital" ? 14 : 12}px;
        border-radius:${m.kind === "hospital" ? "4px" : "999px"};
        background:${m.color};border:2px solid #fff;
        box-shadow:0 1px 4px rgba(0,0,0,.35);
        display:block;flex:none;
      `;
      el.appendChild(dot);

      if (m.kind === "incident") {
        const ring = document.createElement("span");
        ring.dataset.markerRing = "true";
        ring.style.cssText = `
          position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;
          border-radius:999px;border:2px solid ${m.color};opacity:.45;
          animation:gh-pulse 2.4s ease-out infinite;
        `;
        el.appendChild(ring);
      }

      const label = document.createElement("span");
      label.dataset.markerLabel = "true";
      label.textContent = m.label;
      label.style.cssText = `
        font:600 11px/1 var(--font-inter),system-ui;color:#FFFFFF;background:#252B35;
        padding:3px 6px;border-radius:6px;white-space:nowrap;
        box-shadow:0 1px 3px rgba(0,0,0,.25);max-width:150px;overflow:hidden;text-overflow:ellipsis;
      `;
      el.appendChild(label);

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        markerClickRef.current[m.id]?.();
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([m.lon, m.lat])
        .addTo(map);
      markersRef.current[m.id] = marker;
    }

    // Remove stale markers
    for (const [id, marker] of Object.entries(markersRef.current)) {
      if (!seen.has(id)) {
        marker.remove();
        delete markersRef.current[id];
      }
    }
  }, [markers, ready]);

  // Routes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const src = map.getSource("routes") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: "FeatureCollection",
      features: routes.map((r) => ({
        type: "Feature",
        properties: { color: r.color, dashed: Boolean(r.dashed), width: r.width ?? 4 },
        geometry: { type: "LineString", coordinates: r.coordinates },
      })),
    });
  }, [routes, ready]);

  // Reachable-range polygons
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const src = map.getSource("areas") as maplibregl.GeoJSONSource | undefined;
    src?.setData({
      type: "FeatureCollection",
      features: polygons.map((p) => ({
        type: "Feature",
        properties: { color: p.color, fillOpacity: p.fillOpacity ?? 0.12 },
        geometry: { type: "Polygon", coordinates: [p.coordinates] },
      })),
    });
  }, [polygons, ready]);

  // Wards
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !wardGeojson) return;
    const src = map.getSource("wards") as maplibregl.GeoJSONSource | undefined;
    src?.setData(wardGeojson);
  }, [wardGeojson, ready, showWards]);

  // Fit bounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !fitTo || fitTo.length === 0) return;
    if (fitTo.length === 1) {
      map.easeTo({ center: fitTo[0] as LngLatLike, zoom: 14 });
      return;
    }
    const bounds = fitTo.reduce(
      (b, c) => b.extend(c as LngLatLike),
      new maplibregl.LngLatBounds(fitTo[0] as LngLatLike, fitTo[0] as LngLatLike),
    );
    map.fitBounds(bounds, { padding: 80, maxZoom: 14.5, duration: 700 });
  }, [fitTo, ready]);

  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-hairline)] bg-[var(--color-lavender-soft)]", className)}>
      <div ref={containerRef} className="h-full w-full" />
      {!ready && !failed && (
        <div className="absolute inset-0 grid place-items-center">
          <p className="text-[12.5px] font-medium text-[var(--color-plum-600)]">Loading map…</p>
        </div>
      )}
      {ready && markers.length === 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
          <span className="rounded-full bg-[var(--color-card-primary)]/90 px-3 py-1 text-[11px] font-medium text-[var(--color-plum-600)] shadow-sm">
            No incidents match this filter
          </span>
        </div>
      )}
      {failed && (
        <div className="absolute inset-x-0 bottom-0 bg-[var(--color-unavailable-soft)] px-3 py-2 text-[11.5px] text-[var(--color-unavailable)]">
          Basemap tiles unavailable. Markers and routes still reflect live data.
        </div>
      )}
      <style jsx global>{`
        @keyframes gh-pulse {
          0% { transform: scale(0.6); opacity: 0.55; }
          70% { transform: scale(1.5); opacity: 0; }
          100% { transform: scale(1.5); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
