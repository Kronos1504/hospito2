"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Cuboid, Layers, LocateFixed, Minus, Plus } from "lucide-react";

import {
  AMBULANCE_STATUS_META,
  HOSPITAL_STATUS_META,
  MUMBAI_VIEW_BOUNDS,
  buildIncidentRoutes,
  type HospitalStatus,
  type PublicAmbulance,
  type PublicEmergency,
  type PublicHospital,
} from "@/lib/public-dashboard";
import { cn } from "@/lib/utils";

export type MapSelection = { kind: "hospital" | "ambulance" | "emergency"; id: string } | null;

export type MapKindFilter = { hospital: boolean; ambulance: boolean; emergency: boolean };

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

// MapLibre loads vector tiles one at a time per worker, so a handful of
// workers is what makes zoomed-in 3D tiles arrive quickly. Must be set before
// the first map is created.
if (typeof window !== "undefined") {
  maplibregl.setWorkerCount(6);
}
const INITIAL_PITCH = 55;
const INITIAL_BEARING = -20;
const FIT_3D_ZOOM_OFFSET = 0.15;
/** Opening 3D city view: South Mumbai (Fort–Marine Drive–CSMT) at building scale. */
const CITY_VIEW = { center: [72.834, 18.945] as [number, number], zoom: 14.2 };
const OVERVIEW_ZOOM_LIMIT = 11.5;

/** Navy recolour applied to the OpenFreeMap dark basemap after load. */
const RECOLOR: Array<["background-color" | "fill-color" | "line-color" | "text-color", string, string]> = [
  ["background-color", "background", "#061224"],
  ["fill-color", "water", "#0a2342"],
  ["line-color", "waterway", "#0f2f5c"],
  ["fill-color", "landcover_wood", "#0a2233"],
  ["fill-color", "landuse_park", "#0b2433"],
  ["fill-color", "landuse_residential", "#0a1a2f"],
  ["fill-color", "building", "#0c1f3a"],
  ["line-color", "highway_path", "#14304f"],
  ["line-color", "highway_minor", "#17365c"],
  ["line-color", "highway_major_casing", "rgba(37,99,235,0.30)"],
  ["line-color", "highway_major_inner", "#1d4373"],
  ["line-color", "highway_major_subtle", "#1d4373"],
  ["line-color", "highway_motorway_casing", "rgba(56,189,248,0.34)"],
  ["line-color", "highway_motorway_inner", "#2d68ab"],
  ["line-color", "highway_motorway_subtle", "#1d4373"],
  ["line-color", "railway", "#17365c"],
  ["line-color", "railway_minor", "#17365c"],
  ["line-color", "railway_transit", "#17365c"],
  ["line-color", "boundary_state", "rgba(96,165,250,0.20)"],
  ["line-color", "boundary_country_z0-4", "rgba(96,165,250,0.26)"],
  ["line-color", "boundary_country_z5-", "rgba(96,165,250,0.26)"],
  ["text-color", "place_other", "#7f9cc4"],
  ["text-color", "place_suburb", "#88a6cd"],
  ["text-color", "place_town", "#88a6cd"],
  ["text-color", "place_city", "#a9c4e6"],
  ["text-color", "place_city_large", "#bcd3ee"],
  ["text-color", "water_name", "#4b83bf"],
  ["text-color", "highway_name_other", "#6a8cb8"],
  ["text-color", "highway_name_motorway", "#7da2cf"],
];

/** Mumbai landmarks drawn as labelled points for orientation. */
const LANDMARKS: Array<{ name: string; lon: number; lat: number }> = [
  { name: "Gateway of India", lon: 72.8347, lat: 18.922 },
  { name: "CSMT", lon: 72.8354, lat: 18.9398 },
  { name: "Marine Drive", lon: 72.823, lat: 18.944 },
  { name: "Nariman Point", lon: 72.8236, lat: 18.9271 },
  { name: "Elephanta Caves", lon: 72.931, lat: 18.9633 },
  { name: "Haji Ali Dargah", lon: 72.8089, lat: 18.9827 },
  { name: "Siddhivinayak Temple", lon: 72.831, lat: 19.0169 },
  { name: "Worli Sea Face", lon: 72.817, lat: 19.008 },
  { name: "Bandra–Worli Sea Link", lon: 72.8165, lat: 19.035 },
  { name: "Bandra Fort", lon: 72.8194, lat: 19.0425 },
  { name: "Juhu Beach", lon: 72.8265, lat: 19.099 },
  { name: "CSMIA Airport T2", lon: 72.8679, lat: 19.0974 },
  { name: "Powai Lake", lon: 72.905, lat: 19.123 },
  { name: "Film City", lon: 72.8802, lat: 19.1602 },
  { name: "Sanjay Gandhi National Park", lon: 72.89, lat: 19.21 },
  { name: "Hanging Gardens", lon: 72.8055, lat: 18.956 },
];

const LANDMARK_GEOJSON: GeoJSON.FeatureCollection<GeoJSON.Point> = {
  type: "FeatureCollection",
  features: LANDMARKS.map((l) => ({
    type: "Feature",
    properties: { name: l.name },
    geometry: { type: "Point", coordinates: [l.lon, l.lat] },
  })),
};

const EMPTY_FC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

type LayerKey = "routes" | "landmarks" | "wards";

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

function setLayerVisible(map: MapLibreMap, id: string, visible: boolean) {
  if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
}

/** Recolour the basemap and add the 3D / detail layers once the style is ready. */
function decorateMap(instance: MapLibreMap, threeD: boolean, layers: Record<LayerKey, boolean>) {
  for (const [prop, layer, value] of RECOLOR) {
    if (!instance.getLayer(layer)) continue;
    try {
      instance.setPaintProperty(layer, prop, value);
    } catch {
      // Basemap style changed upstream; keep the default layer paint.
    }
  }

  // Atmosphere + light for the 3D perspective.
  try {
    instance.setSky({
      "sky-color": "#07172f",
      "sky-horizon-blend": 0.55,
      "horizon-color": "#163a6b",
      "horizon-fog-blend": 0.6,
      "fog-color": "#0a1c38",
      "fog-ground-blend": 0.9,
      "atmosphere-blend": 0.55,
    });
    instance.setLight({ anchor: "viewport", color: "#e6f2ff", intensity: 0.55, position: [1.5, 210, 32] });
  } catch {
    // Sky / light are cosmetic; older styles keep working without them.
  }

  const firstSymbol = instance.getStyle().layers.find((l) => l.type === "symbol")?.id;

  // Ward boundaries (static GeoJSON in /public).
  instance.addSource("gh-wards", { type: "geojson", data: "/mumbai-wards.geojson" });
  instance.addLayer(
    {
      id: "gh-wards-line",
      type: "line",
      source: "gh-wards",
      layout: { visibility: layers.wards ? "visible" : "none" },
      paint: {
        "line-color": "#60a5fa",
        "line-opacity": 0.26,
        "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.5, 13, 1.1],
        "line-dasharray": [3, 2],
      },
    },
    firstSymbol,
  );

  // Curved response routes.
  instance.addSource("gh-routes", { type: "geojson", data: EMPTY_FC });
  instance.addLayer(
    {
      id: "gh-route-glow",
      type: "line",
      source: "gh-routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["match", ["get", "kind"], "to_scene", "#38bdf8", "#3b82f6"],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 5, 14, 12],
        "line-opacity": 0.22,
        "line-blur": 4,
      },
    },
    firstSymbol,
  );
  instance.addLayer(
    {
      id: "gh-route-line",
      type: "line",
      source: "gh-routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["match", ["get", "kind"], "to_scene", "#7dd3fc", "#60a5fa"],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.4, 14, 2.6],
        "line-opacity": 0.92,
      },
    },
    firstSymbol,
  );

  // Soft glow around active emergencies.
  instance.addSource("gh-emergency-glow", { type: "geojson", data: EMPTY_FC });
  instance.addLayer(
    {
      id: "gh-emergency-aura",
      type: "circle",
      source: "gh-emergency-glow",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 10, 12, 26, 15, 64],
        "circle-color": "#f43f5e",
        "circle-opacity": 0.2,
        "circle-blur": 1,
      },
    },
    firstSymbol,
  );
  instance.addLayer(
    {
      id: "gh-emergency-ring",
      type: "circle",
      source: "gh-emergency-glow",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 6, 13, 13, 16, 26],
        "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-color": "#fb7185",
        "circle-stroke-width": 1.4,
        "circle-stroke-opacity": 0.7,
      },
    },
    firstSymbol,
  );

  // 3D buildings extruded from OpenMapTiles height attributes.
  instance.addLayer(
    {
      id: "gh-buildings-3d",
      type: "fill-extrusion",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 12.2,
      layout: { visibility: threeD ? "visible" : "none" },
      paint: {
        "fill-extrusion-color": [
          "interpolate",
          ["linear"],
          ["coalesce", ["get", "render_height"], ["get", "height"], 6],
          0,
          "#1d4076",
          20,
          "#2a5a9c",
          80,
          "#3f7fc9",
          200,
          "#66a8f0",
        ],
        "fill-extrusion-height": [
          "interpolate",
          ["linear"],
          ["zoom"],
          12.2,
          0,
          13.0,
          ["*", 1.8, ["coalesce", ["get", "render_height"], ["get", "height"], 8]],
        ],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], ["get", "min_height"], 0],
        "fill-extrusion-opacity": 0.92,
        "fill-extrusion-vertical-gradient": true,
      },
    },
    firstSymbol,
  );

  // Landmarks: dot + label for orientation.
  instance.addSource("gh-landmarks", { type: "geojson", data: LANDMARK_GEOJSON });
  const landmarksVisible = layers.landmarks ? "visible" : "none";
  instance.addLayer(
    {
      id: "gh-landmark-halo",
      type: "circle",
      source: "gh-landmarks",
      minzoom: 9,
      layout: { visibility: landmarksVisible },
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 5, 14, 14],
        "circle-color": "#38bdf8",
        "circle-opacity": 0.22,
        "circle-blur": 1,
      },
    },
    firstSymbol,
  );
  instance.addLayer(
    {
      id: "gh-landmark-dot",
      type: "circle",
      source: "gh-landmarks",
      minzoom: 9,
      layout: { visibility: landmarksVisible },
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 2.2, 14, 4],
        "circle-color": "#7dd3fc",
        "circle-stroke-color": "#061224",
        "circle-stroke-width": 1,
        "circle-opacity": 0.95,
      },
    },
    firstSymbol,
  );
  instance.addLayer({
    id: "gh-landmark-label",
    type: "symbol",
    source: "gh-landmarks",
    minzoom: 10.6,
    layout: {
      visibility: landmarksVisible,
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 10.6, 10, 14, 12.5],
      "text-offset": [0, 1.05],
      "text-anchor": "top",
      "text-max-width": 9,
      "text-optional": true,
    },
    paint: {
      "text-color": "#9fd0ff",
      "text-halo-color": "#06142b",
      "text-halo-width": 1.4,
      "text-opacity": 0.92,
    },
  });
}

function LayerToggle({
  checked,
  onChange,
  label,
  color,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  color: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] font-medium text-slate-300 transition-colors hover:bg-white/[0.05] hover:text-white"
    >
      <span className="inline-flex items-center gap-2">
        <span className="size-1.5 rounded-full" style={{ background: color }} />
        {label}
      </span>
      <span
        className={cn(
          "relative h-4 w-7 shrink-0 rounded-full transition-colors",
          checked ? "bg-blue-500" : "bg-white/15",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-3 rounded-full bg-white transition-all",
            checked ? "left-3.5" : "left-0.5",
          )}
        />
      </span>
    </button>
  );
}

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
  default3d = true,
  showLayerPanel = false,
  focusZoom = 14.6,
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
  default3d?: boolean;
  showLayerPanel?: boolean;
  focusZoom?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Map<string, MarkerEntry>>(new Map());
  const specsRef = useRef<MarkerSpec[]>([]);
  const onSelectRef = useRef(onSelect);
  const selectionRef = useRef(selection);
  const is3dRef = useRef(default3d);
  const layersRef = useRef<Record<LayerKey, boolean>>({ routes: true, landmarks: true, wards: true });
  const focusZoomRef = useRef(focusZoom);
  const homeRef = useRef<{ center: [number, number]; zoom: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [is3d, setIs3d] = useState(default3d);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    routes: true,
    landmarks: true,
    wards: true,
  });
  const [layersOpen, setLayersOpen] = useState(true);

  const routes = useMemo(
    () => buildIncidentRoutes(emergencies, ambulances, hospitals),
    [emergencies, ambulances, hospitals],
  );

  useEffect(() => {
    onSelectRef.current = onSelect;
    selectionRef.current = selection;
  }, [onSelect, selection]);

  useEffect(() => {
    is3dRef.current = is3d;
  }, [is3d]);

  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);

  useEffect(() => {
    focusZoomRef.current = focusZoom;
  }, [focusZoom]);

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
        maxZoom: 17.5,
        maxPitch: 68,
        attributionControl: false,
        maxBounds: [
          [72.45, 18.6],
          [73.45, 19.65],
        ],
        dragRotate: true,
        pitchWithRotate: true,
        touchPitch: true,
        fadeDuration: 200,
      });
      map = instance;
      mapRef.current = instance;

      // "style.load" fires as soon as the basemap style is ready, even while
      // tiles are still streaming in (the later "load" event can lag behind
      // when a second map shares MapLibre's worker pool). Markers and controls
      // only need the style, so ready is set here.
      let styleReady = false;
      instance.on("style.load", () => {
        styleReady = true;
        if (!instance.hasImage("wood-pattern")) {
          instance.addImage("wood-pattern", { width: 1, height: 1, data: new Uint8Array(4) });
        }
        decorateMap(instance, is3dRef.current, layersRef.current);

        // Measure the full-Mumbai overview for the reset button without moving
        // the camera, then open on the 3D city view where buildings and street
        // detail are visible immediately.
        const overview = instance.cameraForBounds(MUMBAI_VIEW_BOUNDS, { padding: 20, bearing: 0 });
        if (overview?.center && typeof overview.zoom === "number") {
          const oc = maplibregl.LngLat.convert(overview.center);
          homeRef.current = { center: [oc.lng, oc.lat], zoom: overview.zoom };
          if (is3dRef.current) {
            instance.jumpTo({
              center: CITY_VIEW.center,
              zoom: CITY_VIEW.zoom,
              pitch: INITIAL_PITCH,
              bearing: INITIAL_BEARING,
            });
          } else {
            instance.jumpTo({ center: oc, zoom: overview.zoom, pitch: 0, bearing: 0 });
          }
        } else {
          instance.fitBounds(MUMBAI_VIEW_BOUNDS, { padding: 20, duration: 0 });
          const c = instance.getCenter();
          homeRef.current = { center: [c.lng, c.lat], zoom: instance.getZoom() };
        }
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

  // Emergency glow points follow the active emergencies.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const src = map.getSource("gh-emergency-glow") as GeoJSONSource | undefined;
    if (!src) return;
    const on = showKinds?.emergency ?? true;
    src.setData({
      type: "FeatureCollection",
      features: on
        ? emergencies.map((e) => ({
            type: "Feature" as const,
            properties: { severity: e.severity },
            geometry: { type: "Point" as const, coordinates: [e.lon, e.lat] },
          }))
        : [],
    });
  }, [emergencies, showKinds?.emergency, ready]);

  // Response routes follow the computed incident routes and the layer toggle.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const src = map.getSource("gh-routes") as GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: "FeatureCollection",
      features: layers.routes
        ? routes.map((r) => ({
            type: "Feature" as const,
            properties: { kind: r.kind },
            geometry: { type: "LineString" as const, coordinates: r.coordinates },
          }))
        : [],
    });
  }, [routes, layers.routes, ready]);

  // Layer visibility toggles.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    setLayerVisible(map, "gh-wards-line", layers.wards);
    setLayerVisible(map, "gh-landmark-halo", layers.landmarks);
    setLayerVisible(map, "gh-landmark-dot", layers.landmarks);
    setLayerVisible(map, "gh-landmark-label", layers.landmarks);
    setLayerVisible(map, "gh-buildings-3d", is3d);
  }, [layers, is3d, ready]);

  // Selection styling + fly to the selected marker (closer in, 3D buildings visible).
  useEffect(() => {
    for (const entry of markersRef.current.values()) {
      const isSelected = selection?.kind === entry.kind && selection.id === entry.id;
      entry.el.classList.toggle("is-selected", isSelected);
      entry.el.style.zIndex = isSelected ? "9" : entry.kind === "emergency" ? "5" : entry.kind === "ambulance" ? "4" : "2";
    }
    const map = mapRef.current;
    if (!selection || !ready || !map) return;
    const target = specsRef.current.find((s) => s.kind === selection.kind && s.id === selection.id);
    if (target) {
      map.flyTo({
        center: [target.lon, target.lat],
        zoom: Math.max(map.getZoom(), focusZoomRef.current),
        pitch: is3dRef.current ? 52 : 0,
        bearing: is3dRef.current ? -18 : 0,
        speed: 1.15,
        curve: 1.35,
        duration: 1500,
      });
    }
  }, [selection, ready]);

  const toggle3d = () => {
    const map = mapRef.current;
    if (!map) return;
    const next = !is3dRef.current;
    is3dRef.current = next;
    setIs3d(next);
    map.easeTo({
      pitch: next ? Math.max(map.getPitch(), 46) : 0,
      bearing: next ? (map.getBearing() === 0 ? INITIAL_BEARING : map.getBearing()) : 0,
      duration: 800,
    });
  };

  // Toggles between the full-Mumbai overview and the close 3D city view.
  const resetView = () => {
    const map = mapRef.current;
    if (!map) return;
    const home = homeRef.current;
    const threeD = is3dRef.current;
    if (map.getZoom() < OVERVIEW_ZOOM_LIMIT) {
      map.flyTo({
        center: CITY_VIEW.center,
        zoom: CITY_VIEW.zoom,
        pitch: threeD ? INITIAL_PITCH : 0,
        bearing: threeD ? INITIAL_BEARING : 0,
        speed: 1.2,
        curve: 1.35,
        duration: 1400,
      });
      return;
    }
    map.easeTo({
      center: home?.center ?? [72.955, 19.06],
      zoom: (home?.zoom ?? 10.2) - (threeD ? FIT_3D_ZOOM_OFFSET : 0),
      pitch: threeD ? 42 : 0,
      bearing: threeD ? -16 : 0,
      duration: 900,
    });
  };

  const controlClass =
    "grid size-9 place-items-center rounded-lg border border-white/10 bg-[#0a1c38]/90 text-slate-200 backdrop-blur transition-colors hover:bg-[#143259] hover:text-white";
  const threeDClass =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[10.5px] font-bold tracking-[0.04em] backdrop-blur transition-colors";

  return (
    <div className={cn("relative overflow-hidden bg-[#061224]", className)}>
      <div ref={containerRef} className="h-full w-full" />

      {!ready && !failed && (
        <div className="absolute inset-0 grid place-items-center bg-[#061224]">
          <p className="text-[12.5px] font-medium text-slate-400">Loading Mumbai map…</p>
        </div>
      )}
      {failed && !ready && (
        <div className="absolute inset-0 grid place-items-center bg-[#061224] px-6 text-center">
          <p className="max-w-xs text-[12px] leading-relaxed text-slate-400">
            Basemap tiles are unavailable right now. Map markers still reflect the latest network snapshot.
          </p>
        </div>
      )}

      {/* Map layers panel (full map, desktop) */}
      {showLayerPanel && (
        <div className="absolute right-3 top-3 z-10 hidden flex-col items-end gap-1.5 md:flex">
          <button
            type="button"
            onClick={() => setLayersOpen((v) => !v)}
            aria-expanded={layersOpen}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#06142b]/92 px-2.5 text-[11px] font-semibold text-slate-200 backdrop-blur transition-colors hover:bg-[#0d2244] hover:text-white"
          >
            <Layers className="size-3.5 text-blue-300" /> Layers
          </button>
          {layersOpen && (
            <div className="w-[182px] rounded-xl border border-white/10 bg-[#06142b]/95 p-1.5 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.9)] backdrop-blur">
              <LayerToggle
                checked={layers.routes}
                onChange={() => setLayers((v) => ({ ...v, routes: !v.routes }))}
                label="Response routes"
                color="#60a5fa"
              />
              <LayerToggle
                checked={layers.landmarks}
                onChange={() => setLayers((v) => ({ ...v, landmarks: !v.landmarks }))}
                label="Landmarks"
                color="#7dd3fc"
              />
              <LayerToggle
                checked={layers.wards}
                onChange={() => setLayers((v) => ({ ...v, wards: !v.wards }))}
                label="Ward boundaries"
                color="#3b82f6"
              />
              <p className="px-2 pb-1 pt-1.5 text-[10px] leading-snug text-slate-500">
                3D buildings appear as you zoom in with 3D view on.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Zoom, 3D + reset controls */}
      <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={toggle3d}
          aria-pressed={is3d}
          aria-label={is3d ? "Switch to 2D map view" : "Switch to 3D map view"}
          title={is3d ? "3D view on — switch to 2D" : "Switch to 3D view"}
          className={cn(
            threeDClass,
            is3d
              ? "border-blue-400/60 bg-blue-600/35 text-blue-100 hover:bg-blue-600/50 hover:text-white"
              : "border-white/10 bg-[#0a1c38]/90 text-slate-300 hover:bg-[#143259] hover:text-white",
          )}
        >
          <Cuboid className="size-4" /> 3D
        </button>
        <button type="button" onClick={() => mapRef.current?.zoomIn()} aria-label="Zoom in" className={controlClass}>
          <Plus className="size-4" />
        </button>
        <button type="button" onClick={() => mapRef.current?.zoomOut()} aria-label="Zoom out" className={controlClass}>
          <Minus className="size-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          aria-label="Toggle full Mumbai overview and 3D city view"
          title="Toggle full Mumbai / 3D city view"
          className={controlClass}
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
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[3px] w-4 rounded-full bg-[#60a5fa] shadow-[0_0_6px_rgba(96,165,250,0.9)]" />
              Route
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-[#7dd3fc] ring-2 ring-[#38bdf8]/30" />
              Landmark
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
          box-shadow: 0 0 14px rgba(244, 63, 94, 0.55), 0 3px 10px rgba(0, 0, 0, 0.55);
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
          border: 2px solid #061224;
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
