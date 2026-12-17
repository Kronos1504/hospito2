import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal, api } from "./_generated/api";
import { v } from "convex/values";
import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import reference from "./seed/reference.json";
import expansion from "./seed/expansion.json";
import { haversineM, pointInMultiPolygon } from "./lib/geo";

type Expansion = {
  retrievedAt: string;
  hospitals: Array<{
    name: string;
    shortName: string;
    address: string;
    lat: number;
    lon: number;
    hospitalType: string;
    sourceRef: string;
    city: string;
  }>;
};
const exp = expansion as Expansion;

// City profile, monsoon mode and coordination defaults. Inserted by `extras`
// so an existing deployment picks them up without a full re-seed.
const EXPANSION_SETTINGS: Array<[string, unknown, string]> = [
  ["city_name", "Mumbai", "Display name of the configured city"],
  ["city_center_lat", 19.076, "City centre latitude (map default and weather lookup)"],
  ["city_center_lon", 72.8777, "City centre longitude (map default and weather lookup)"],
  ["city_bbox_west", 72.75, "West edge of the city bounding box (geocoding bias and live incidents)"],
  ["city_bbox_south", 18.85, "South edge of the city bounding box"],
  ["city_bbox_east", 73.05, "East edge of the city bounding box"],
  ["city_bbox_north", 19.32, "North edge of the city bounding box"],
  ["monsoon_mode", false, "Manual monsoon allowance (+25% ETA) when the weather feed is unavailable or below threshold"],
];

const EXPANSION_INTEGRATIONS: typeof INTEGRATIONS = [
  ["weather_open_meteo", "Weather (Open-Meteo)", "weather", "api.open-meteo.com", "configured", {}, "Current rainfall at the city centre for ETA adjustments. No API key needed."],
  ["agency_coordination", "Partner agency systems", "coordination", null, "not_configured", {}, "108, private operators, BMC and Mumbai Police are coordinated through manual requests. No partner API is connected."],
];

type PartnerSeed = {
  key: string;
  name: string;
  kind: "ambulance_108" | "private_operator" | "municipal" | "police";
  description: string;
  integrationStatus: "connected" | "manual_shared" | "not_configured";
  notes: string;
};

const PARTNERS: PartnerSeed[] = [
  {
    key: "maha_108",
    name: "Maharashtra 108 Emergency Service (MEMS)",
    kind: "ambulance_108",
    description: "State-wide 108 ambulance dispatch and inter-district patient transport.",
    integrationStatus: "not_configured",
    notes: "Requests are recorded here and passed to 108 by phone. No live API connection.",
  },
  {
    key: "private_operators",
    name: "Private ambulance operators (Mumbai)",
    kind: "private_operator",
    description: "Private ALS/BLS operators and inter-hospital transport providers.",
    integrationStatus: "not_configured",
    notes: "Requests are coordinated manually. No operator API connection.",
  },
  {
    key: "bmc_disaster",
    name: "BMC Disaster Management Cell",
    kind: "municipal",
    description: "Municipal disaster response, ward control rooms and monsoon flood response.",
    integrationStatus: "not_configured",
    notes: "Coordination is manual in this demo. No BMC system connection.",
  },
  {
    key: "mumbai_police_traffic",
    name: "Mumbai Police Traffic Control",
    kind: "police",
    description: "Traffic police control room: corridor clearance, escorts and diversions.",
    integrationStatus: "not_configured",
    notes: "Requests are recorded here and passed to the traffic control room by phone. No live API connection.",
  },
  {
    key: "civic_expansion",
    name: "Thane (TMC) & Navi Mumbai (NMMC) disaster cells",
    kind: "municipal",
    description: "Civic disaster cells for the Thane and Navi Mumbai belt.",
    integrationStatus: "not_configured",
    notes: "Coordination is manual in this demo. No civic system connection.",
  },
];

type Ref = {
  wards: Array<{
    code: string;
    name: string;
    zone: string | null;
    boundary: number[][][][];
    centroidLat: number;
    centroidLon: number;
    sourceName: string;
    sourceRef: string;
    retrievedAt: number;
  }>;
  localities: Array<{
    name: string;
    placeType: string | null;
    lon: number;
    lat: number;
    sourceRef: string;
  }>;
  corridors: Array<{
    key: string;
    name: string;
    geometry: number[][][];
    sourceName: string;
    retrievedAt: number;
  }>;
  hospitals: Array<{
    name: string;
    shortName: string;
    address: string;
    lon: number;
    lat: number;
    hospitalType: string;
    sourceRef: string;
  }>;
};

const ref = reference as Ref;

const CATALOG: Array<[string, string, "facility" | "bed" | "specialist" | "equipment", string, number]> = [
  ["emergency_dept", "Emergency department", "facility", "Staffed emergency receiving capability", 10],
  ["resuscitation_bay", "Resuscitation bay", "facility", "Resuscitation / trauma bay available", 20],
  ["cath_lab", "Cardiac catheterisation lab", "facility", "Cath lab ready to accept an emergency", 30],
  ["thrombolysis", "Thrombolysis capability", "facility", "Stroke thrombolysis pathway available", 40],
  ["ct_scanner", "CT scanner", "facility", "CT available for emergency imaging", 50],
  ["mri", "MRI", "facility", "MRI available", 60],
  ["blood_bank", "Blood bank", "facility", "On-site blood bank with emergency stock", 70],
  ["operating_theatre", "Operating theatre", "facility", "Emergency OT available", 80],
  ["trauma_team", "Trauma team", "facility", "Activated trauma team", 90],
  ["obstetric_theatre", "Obstetric theatre", "facility", "Emergency caesarean capability", 100],
  ["nicu", "Neonatal ICU", "facility", "NICU cots available", 110],
  ["dialysis", "Dialysis", "facility", "Emergency dialysis available", 120],
  ["burn_unit", "Burns unit", "facility", "Burns treatment capability", 130],
  ["icu_bed", "ICU bed", "bed", "Adult intensive care bed", 200],
  ["hdu_bed", "HDU bed", "bed", "High dependency bed", 210],
  ["general_bed", "General bed", "bed", "Inpatient bed", 220],
  ["ventilator", "Ventilator", "bed", "Available ventilator", 230],
  ["isolation_bed", "Isolation bed", "bed", "Isolation-capable bed", 240],
  ["cardiologist", "Cardiologist", "specialist", "Interventional cardiologist on duty", 300],
  ["neurologist", "Neurologist", "specialist", "Neurologist on duty", 310],
  ["neurosurgeon", "Neurosurgeon", "specialist", "Neurosurgeon available", 320],
  ["trauma_surgeon", "Trauma surgeon", "specialist", "General/trauma surgeon on duty", 330],
  ["orthopaedic_surgeon", "Orthopaedic surgeon", "specialist", "Orthopaedic surgeon on duty", 340],
  ["obstetrician", "Obstetrician", "specialist", "Obstetrician on duty", 350],
  ["paediatrician", "Paediatrician", "specialist", "Paediatrician on duty", 360],
  ["anaesthetist", "Anaesthetist", "specialist", "Anaesthetist available", 370],
  ["intensivist", "Intensivist", "specialist", "ICU intensivist on duty", 380],
  ["neuro_interventionist", "Neuro-interventionist", "specialist", "Thrombectomy-capable interventionist", 390],
  ["defibrillator", "Defibrillator", "equipment", "Operational defibrillator", 400],
  ["ecmo", "ECMO", "equipment", "ECMO circuit available", 410],
  ["ventilator_unit", "Transport ventilator", "equipment", "Ventilator unit available", 420],
];

const TEMPLATES: Array<[string, string, "essential" | "desirable", number, string]> = [
  ["cardiac", "emergency_dept", "essential", 1, "Receiving emergency department"],
  ["cardiac", "icu_bed", "essential", 1, "Post-intervention intensive care"],
  ["cardiac", "cardiologist", "essential", 1, "Cardiac specialist assessment"],
  ["cardiac", "cath_lab", "desirable", 1, "Primary PCI if STEMI confirmed"],
  ["cardiac", "ventilator", "desirable", 1, "Respiratory support"],
  ["cardiac", "defibrillator", "desirable", 1, "Rhythm management"],
  ["stroke", "emergency_dept", "essential", 1, "Receiving emergency department"],
  ["stroke", "ct_scanner", "essential", 1, "Imaging before thrombolysis"],
  ["stroke", "neurologist", "essential", 1, "Stroke assessment"],
  ["stroke", "icu_bed", "essential", 1, "Post-thrombolysis monitoring"],
  ["stroke", "thrombolysis", "desirable", 1, "Thrombolysis pathway"],
  ["stroke", "neuro_interventionist", "desirable", 1, "Thrombectomy capability"],
  ["trauma", "emergency_dept", "essential", 1, "Receiving emergency department"],
  ["trauma", "trauma_team", "essential", 1, "Activated trauma team"],
  ["trauma", "operating_theatre", "essential", 1, "Emergency surgery"],
  ["trauma", "blood_bank", "essential", 1, "Haemorrhage control"],
  ["trauma", "icu_bed", "essential", 1, "Critical care"],
  ["trauma", "trauma_surgeon", "desirable", 1, "Surgical lead"],
  ["trauma", "ct_scanner", "desirable", 1, "Trauma imaging"],
  ["road_accident", "emergency_dept", "essential", 1, "Receiving emergency department"],
  ["road_accident", "trauma_team", "essential", 1, "Activated trauma team"],
  ["road_accident", "operating_theatre", "essential", 1, "Emergency surgery"],
  ["road_accident", "blood_bank", "essential", 1, "Haemorrhage control"],
  ["road_accident", "icu_bed", "essential", 1, "Critical care"],
  ["road_accident", "orthopaedic_surgeon", "desirable", 1, "Fracture management"],
  ["obstetric", "emergency_dept", "essential", 1, "Receiving emergency department"],
  ["obstetric", "obstetrician", "essential", 1, "Obstetric assessment"],
  ["obstetric", "obstetric_theatre", "essential", 1, "Emergency caesarean"],
  ["obstetric", "blood_bank", "essential", 1, "Postpartum haemorrhage"],
  ["obstetric", "nicu", "desirable", 1, "Neonatal support"],
  ["obstetric", "anaesthetist", "desirable", 1, "Anaesthesia"],
  ["general_critical", "emergency_dept", "essential", 1, "Receiving emergency department"],
  ["general_critical", "icu_bed", "essential", 1, "Critical care"],
  ["general_critical", "ventilator", "desirable", 1, "Respiratory support"],
  ["general_critical", "intensivist", "desirable", 1, "ICU specialist"],
];

const SETTINGS: Array<[string, unknown, string]> = [
  ["matching.default_radius_m", 12000, "Default hospital search radius in metres"],
  ["matching.max_candidates", 12, "Maximum candidate hospitals returned by the matcher"],
  ["readiness.freshness_minutes", 30, "Default minutes before hospital readiness is considered stale"],
  ["routing.provider", "osrm_public", "Routing provider identifier"],
  ["routing.traffic_aware", false, "True only when a real traffic provider is configured"],
  ["eta.material_change_minutes", 5, "ETA change that requires notifying the receiving hospital"],
  ["family.link_default_hours", 72, "Default family tracking link lifetime"],
];

const INTEGRATIONS: Array<[string, string, string, string | null, string, unknown, string]> = [
  ["osm_tiles", "OpenStreetMap basemap", "map", "OpenFreeMap (OpenStreetMap data)", "configured", { style: "https://tiles.openfreemap.org/styles/positron" }, "Real public basemap tiles."],
  ["osrm_routing", "OSRM road routing", "routing", "router.project-osrm.org", "configured", { profile: "driving", alternatives: true }, "Real road-network routing. Not traffic-aware."],
  ["osm_geocoding", "Nominatim geocoding", "geocoding", "nominatim.openstreetmap.org", "configured", {}, "Real address search, rate limited to 1 request/second."],
  ["traffic_provider", "Real-time traffic", "traffic", null, "not_configured", {}, "No traffic provider configured. ETAs are road-network estimates, not live traffic."],
  ["hospital_feed", "Hospital capacity feed", "hospital_feed", "Simulated feed", "degraded", { provenance: "simulated" }, "Capacity data is SIMULATED for demonstration. Not a real hospital integration."],
  ["sms_provider", "SMS notifications", "notification", null, "not_configured", {}, "No SMS provider configured. In-app notifications only."],
  ["email_provider", "Email notifications", "notification", null, "not_configured", {}, "No email provider configured. In-app notifications only."],
  ["convex_auth", "Convex authentication", "auth", "Convex Auth", "configured", {}, "Email/password authentication with server-side role enforcement."],
];

const FLEET: Array<[string, string, string, string[], string, number, number, number, number]> = [
  ["MH-01-AMB-01", "MH01AB0001", "als", ["defibrillator", "ventilator_unit", "oxygen"], "Andheri Fire Station", 72.856, 19.119, 2, 12],
  ["MH-01-AMB-02", "MH01AB0002", "cardiac_als", ["defibrillator", "ecmo", "ventilator_unit"], "Bandra Station", 72.841, 19.06, 3, 10],
  ["MH-01-AMB-03", "MH01AB0003", "bls", ["oxygen", "stretcher"], "Dadar Fire Station", 72.844, 19.019, 1, 15],
  ["MH-01-AMB-04", "MH01AB0004", "als", ["defibrillator", "ventilator_unit"], "Kurla Station", 72.879, 19.07, 4, 18],
  ["MH-01-AMB-05", "MH01AB0005", "cardiac_als", ["defibrillator", "ecmo"], "Powai", 72.905, 19.12, 2, 11],
  ["MH-01-AMB-06", "MH01AB0006", "bls", ["oxygen"], "Sion Hospital Gate", 72.86, 19.038, 6, 25],
  ["MH-01-AMB-07", "MH01AB0007", "als", ["defibrillator", "ventilator_unit", "oxygen"], "Andheri East Depot", 72.87, 19.115, 1, 9],
  ["MH-01-AMB-08", "MH01AB0008", "bls", ["oxygen", "stretcher"], "Ghatkopar", 72.908, 19.085, 5, 20],
  ["MH-01-AMB-09", "MH01AB0009", "als", ["defibrillator", "ventilator_unit"], "Borivali", 72.856, 19.23, 3, 14],
  ["MH-01-AMB-10", "MH01AB0010", "cardiac_als", ["defibrillator", "ecmo", "ventilator_unit"], "Worli Sea Face", 72.817, 19.01, 2, 13],
  ["MH-01-AMB-11", "MH01AB0011", "bls", ["oxygen"], "Chembur", 72.9, 19.055, 7, 30],
  ["MH-01-AMB-12", "MH01AB0012", "als", ["defibrillator", "ventilator_unit"], "Mulund", 72.956, 19.172, 4, 16],
  ["MH-01-AMB-13", "MH01AB0013", "bls", ["oxygen", "stretcher"], "Vashi", 72.998, 19.075, 2, 22],
  ["MH-01-AMB-14", "MH01AB0014", "als", ["defibrillator", "ventilator_unit"], "Thane Station", 72.97, 19.19, 3, 17],
  ["MH-01-AMB-15", "MH01AB0015", "bls", ["oxygen"], "Colaba", 72.825, 18.915, 9, 35],
  ["MH-01-AMB-16", "MH01AB0016", "als", ["defibrillator", "ventilator_unit"], "Malad", 72.846, 19.19, 2, 12],
  ["MH-01-AMB-17", "MH01AB0017", "bls", ["oxygen"], "Kandivali", 72.85, 19.21, 5, 19],
  ["MH-01-AMB-18", "MH01AB0018", "als", ["defibrillator", "ventilator_unit"], "Vikhroli", 72.93, 19.11, 3, 15],
];

const CREWS: Array<[string, string, string, string]> = [
  ["MH-01-AMB-01", "Suresh Kadam", "paramedic", "+91 90000 00001"],
  ["MH-01-AMB-01", "Rina Sawant", "emt", "+91 90000 00002"],
  ["MH-01-AMB-02", "Imran Shaikh", "paramedic", "+91 90000 00003"],
  ["MH-01-AMB-03", "Deepak More", "emt", "+91 90000 00004"],
  ["MH-01-AMB-04", "Anil Jadhav", "paramedic", "+91 90000 00005"],
  ["MH-01-AMB-05", "Farah Qureshi", "paramedic", "+91 90000 00006"],
  ["MH-01-AMB-06", "Manoj Pawar", "emt", "+91 90000 00007"],
  ["MH-01-AMB-07", "Vikram Patil", "paramedic", "+91 90000 00008"],
  ["MH-01-AMB-07", "Neha Kulkarni", "emt", "+91 90000 00009"],
  ["MH-01-AMB-08", "Santosh Gaikwad", "emt", "+91 90000 00010"],
  ["MH-01-AMB-09", "Rahul Bhosale", "paramedic", "+91 90000 00011"],
  ["MH-01-AMB-10", "Aarti Salvi", "paramedic", "+91 90000 00012"],
  ["MH-01-AMB-11", "Kiran Shetty", "emt", "+91 90000 00013"],
  ["MH-01-AMB-12", "Prakash Naik", "paramedic", "+91 90000 00014"],
  ["MH-01-AMB-13", "Sneha Patkar", "emt", "+91 90000 00015"],
  ["MH-01-AMB-14", "Yusuf Khan", "paramedic", "+91 90000 00016"],
  ["MH-01-AMB-15", "Ganesh Sawant", "emt", "+91 90000 00017"],
  ["MH-01-AMB-16", "Ritu Verma", "paramedic", "+91 90000 00018"],
  ["MH-01-AMB-17", "Ajay Chavan", "emt", "+91 90000 00019"],
  ["MH-01-AMB-18", "Sana Ansari", "paramedic", "+91 90000 00020"],
];

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const pct = (seed: number, div: number) => Math.abs(Math.trunc(seed / div)) % 100;

export const referenceData = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("hospitals").first();
    if (existing) return { skipped: true };

    for (const w of ref.wards) {
      await ctx.db.insert("wards", {
        code: w.code,
        name: w.name,
        zone: w.zone ?? undefined,
        boundary: w.boundary,
        centroidLat: w.centroidLat,
        centroidLon: w.centroidLon,
        provenance: "real",
        sourceName: w.sourceName,
        sourceRef: w.sourceRef,
        retrievedAt: w.retrievedAt,
      });
    }
    for (const l of ref.localities) {
      await ctx.db.insert("localities", {
        name: l.name,
        placeType: l.placeType ?? undefined,
        lat: l.lat,
        lon: l.lon,
        provenance: "real",
        sourceRef: l.sourceRef,
      });
    }
    for (const c of ref.corridors) {
      await ctx.db.insert("roadCorridors", {
        key: c.key,
        name: c.name,
        geometry: c.geometry,
        provenance: "real",
        sourceName: c.sourceName,
        retrievedAt: c.retrievedAt,
      });
    }
    const wards = await ctx.db.query("wards").collect();
    const localities = await ctx.db.query("localities").collect();
    const now = Date.now();
    for (const h of ref.hospitals) {
      let wardCode: string | undefined;
      const ward = wards.find((w) =>
        pointInMultiPolygon(h.lon, h.lat, w.boundary),
      );
      if (ward) wardCode = ward.code;
      let locality: string | undefined;
      let nearest = Number.POSITIVE_INFINITY;
      for (const l of localities) {
        const d = haversineM({ lat: h.lat, lon: h.lon }, l);
        if (d < nearest) {
          nearest = d;
          locality = l.name;
        }
      }
      await ctx.db.insert("hospitals", {
        name: h.name,
        shortName: h.shortName,
        address: h.address,
        wardCode,
        locality,
        lat: h.lat,
        lon: h.lon,
        locationProvenance: "real",
        hospitalType: h.hospitalType as never,
        hospitalTypeProvenance: "manual",
        sourceName: "OpenStreetMap",
        sourceRef: h.sourceRef,
        sourceRetrievedAt: 1765446900000,
        receivingStatus: "unknown",
        receivingStatusProvenance: "unknown",
        dataFeedType: "simulated",
        simFeedState: "online",
        simPinned: false,
        verificationStatus: "unverified",
        freshnessThresholdMinutes: 30,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    for (const [key, label, kind, description, sortOrder] of CATALOG) {
      await ctx.db.insert("capabilityCatalog", {
        key, label, kind, description, sortOrder,
      });
    }
    for (const [category, key, level, min, rationale] of TEMPLATES) {
      await ctx.db.insert("requirementTemplates", {
        category: category as never,
        capabilityKey: key,
        requirementLevel: level,
        minQuantity: min,
        rationale,
        validationStatus: "default_unvalidated",
        updatedAt: now,
      });
    }
    for (const [key, value, description] of SETTINGS) {
      await ctx.db.insert("platformSettings", {
        key, value, description, updatedAt: now,
      });
    }
    for (const [key, name, category, provider, status, config, notes] of INTEGRATIONS) {
      await ctx.db.insert("integrations", {
        key, name, category,
        provider: provider ?? undefined,
        status, config, notes, updatedAt: now,
      });
    }
    for (const name of [
      "Golden Hour Control",
      "Mumbai Emergency Dispatch (demo)",
      "Mumbai Ambulance Service (demo)",
    ]) {
      await ctx.db.insert("organizations", {
        name,
        orgType: name.includes("Ambulance")
          ? "ambulance_operator"
          : name.includes("Dispatch")
            ? "dispatch_center"
            : "platform",
        isSimulated: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    return { skipped: false, hospitals: ref.hospitals.length };
  },
});

export const capacity = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("hospitalResources").first();
    if (existing) return { skipped: true };
    const hospitals = await ctx.db.query("hospitals").collect();
    const catalog = await ctx.db.query("capabilityCatalog").collect();
    const now = Date.now();

    for (const h of hospitals) {
      const seed = hash(h._id);
      const p1 = pct(seed, 1);
      const p2 = pct(seed, 7);
      const p3 = pct(seed, 13);
      const p4 = pct(seed, 29);
      const p5 = pct(seed, 41);
      const p6 = pct(seed, 53);
      const p7 = pct(seed, 67);
      const tier =
        h.hospitalType === "municipal" || h.hospitalType === "state_government"
          ? 1
          : h.hospitalType === "central_government"
            ? 0.9
            : h.hospitalType === "trust"
              ? 0.85
              : 0.7;

      for (const k of catalog.filter((c) => c.kind === "facility")) {
        let status: string;
        switch (k.key) {
          case "emergency_dept": status = "available"; break;
          case "resuscitation_bay": status = p1 < 70 ? "available" : "limited"; break;
          case "cath_lab": status = p2 < 35 * tier ? "available" : p2 < 55 ? "limited" : "unavailable"; break;
          case "thrombolysis": status = p3 < 60 * tier ? "available" : "unavailable"; break;
          case "ct_scanner": status = p4 < 85 * tier ? "available" : p4 < 95 ? "limited" : "unavailable"; break;
          case "mri": status = p5 < 45 * tier ? "available" : "unavailable"; break;
          case "blood_bank": status = p6 < 80 * tier ? "available" : "limited"; break;
          case "operating_theatre": status = p7 < 75 * tier ? "available" : p7 < 90 ? "limited" : "unavailable"; break;
          case "trauma_team": status = p1 < 55 * tier ? "available" : "unavailable"; break;
          case "obstetric_theatre": status = p2 < 70 * tier ? "available" : "limited"; break;
          case "nicu": status = p3 < 50 * tier ? "available" : "unavailable"; break;
          case "dialysis": status = p4 < 60 * tier ? "available" : "unavailable"; break;
          case "burn_unit": status = p5 < 15 ? "available" : "unavailable"; break;
          default: status = "unknown";
        }
        await ctx.db.insert("hospitalCapabilities", {
          hospitalId: h._id,
          capabilityKey: k.key,
          status: status as never,
          provenance: "simulated",
          verified: false,
          reportedAt: now - (p1 % 12) * 60_000,
          updatedAt: now,
        });
      }

      const bedValues: Record<string, number> = {
        icu_bed: Math.max(0, Math.round((p1 % 18) * (h.hospitalType === "municipal" ? 1.4 : h.hospitalType === "trust" ? 1.1 : 0.8))),
        hdu_bed: p2 % 10,
        general_bed: p3 % 40,
        ventilator: p1 % 8,
        isolation_bed: p2 % 5,
      };
      const bedTotals: Record<string, number> = {
        icu_bed: 24, hdu_bed: 12, general_bed: 60, ventilator: 10, isolation_bed: 6,
      };
      for (const k of catalog.filter((c) => c.kind === "bed")) {
        await ctx.db.insert("hospitalResources", {
          hospitalId: h._id,
          resourceKey: k.key,
          availableCount: bedValues[k.key],
          totalCount: bedTotals[k.key],
          provenance: "simulated",
          verified: false,
          reportedAt: now - (p2 % 15) * 60_000,
          updatedAt: now,
        });
      }

      for (const k of catalog.filter((c) => c.kind === "specialist")) {
        const p = pct(seed, 3);
        const q = pct(seed, 17);
        const r = pct(seed, 31);
        let status: string;
        if (["cardiologist", "neurologist", "trauma_surgeon", "obstetrician"].includes(k.key)) {
          const cutoff = h.hospitalType === "municipal" ? 62 : h.hospitalType === "trust" ? 55 : 45;
          status = p < cutoff ? "available" : p < 80 ? "on_call" : "unavailable";
        } else if (["neurosurgeon", "neuro_interventionist"].includes(k.key)) {
          status = q < 25 ? "available" : q < 45 ? "on_call" : "unavailable";
        } else if (k.key === "intensivist") {
          status = r < 70 ? "available" : r < 88 ? "on_call" : "unavailable";
        } else {
          status = q < 65 ? "available" : q < 85 ? "on_call" : "unavailable";
        }
        await ctx.db.insert("hospitalSpecialists", {
          hospitalId: h._id,
          specialtyKey: k.key,
          status: status as never,
          onDutyCount: p < 60 ? 1 : 0,
          provenance: "simulated",
          verified: false,
          reportedAt: now - (r % 20) * 60_000,
          updatedAt: now,
        });
      }

      for (const k of catalog.filter((c) => c.kind === "equipment")) {
        await ctx.db.insert("hospitalEquipment", {
          hospitalId: h._id,
          equipmentKey: k.key,
          status: pct(seed, 19) < 85 ? "operational" : "limited",
          availableCount: (pct(seed, 37) % 6) + 1,
          totalCount: 6,
          provenance: "simulated",
          verified: false,
          reportedAt: now - (pct(seed, 43) % 18) * 60_000,
          updatedAt: now,
        });
      }

      await ctx.db.patch(h._id, {
        receivingStatus: pct(seed, 5) < 88 ? "accepting" : "restricted",
        receivingStatusProvenance: "simulated",
        receivingStatusUpdatedAt: now - (pct(seed, 61) % 10) * 60_000,
        dataFeedType: "simulated",
        simFeedState: "online",
        updatedAt: now,
      });
    }

    const byName = new Map(hospitals.map((h) => [h.name, h]));
    const close = byName.get("Criticare Multispeciality Hospital, Andheri");
    const ready = byName.get("Kokilaben Dhirubhai Ambani Hospital");
    const unknown = byName.get("Holy Spirit Hospital");

    async function pinHospital(
      id: Id<"hospitals"> | undefined,
      minutes: number,
    ) {
      if (!id) return;
      await ctx.db.patch(id, {
        receivingStatus: "accepting",
        receivingStatusProvenance: "simulated",
        receivingStatusUpdatedAt: now - minutes * 60_000,
        simPinned: true,
        updatedAt: now,
      });
    }
    await pinHospital(close?._id, 4);
    await pinHospital(ready?._id, 3);
    await pinHospital(unknown?._id, 2);

    async function setResource(
      hospitalId: Id<"hospitals"> | undefined,
      key: string,
      available: number | null,
      total: number | null,
      provenance: "simulated" | "unknown",
      minutes: number | null,
    ) {
      if (!hospitalId) return;
      const rows = await ctx.db
        .query("hospitalResources")
        .withIndex("by_hospital_key", (q) =>
          q.eq("hospitalId", hospitalId).eq("resourceKey", key),
        )
        .collect();
      for (const row of rows) {
        await ctx.db.patch(row._id, {
          availableCount: available ?? undefined,
          totalCount: total ?? undefined,
          provenance,
          verified: false,
          reportedAt: minutes === null ? undefined : now - minutes * 60_000,
          updatedAt: now,
        });
      }
    }
    async function setSpecialist(
      hospitalId: Id<"hospitals"> | undefined,
      key: string,
      status: string,
      provenance: "simulated" | "unknown",
      minutes: number | null,
    ) {
      if (!hospitalId) return;
      const rows = await ctx.db
        .query("hospitalSpecialists")
        .withIndex("by_hospital_key", (q) =>
          q.eq("hospitalId", hospitalId).eq("specialtyKey", key),
        )
        .collect();
      for (const row of rows) {
        await ctx.db.patch(row._id, {
          status: status as never,
          provenance,
          verified: false,
          reportedAt: minutes === null ? undefined : now - minutes * 60_000,
          updatedAt: now,
        });
      }
    }
    async function setCapability(
      hospitalId: Id<"hospitals"> | undefined,
      keys: string[],
      status: string,
      minutes: number,
    ) {
      if (!hospitalId) return;
      for (const key of keys) {
        const rows = await ctx.db
          .query("hospitalCapabilities")
          .withIndex("by_hospital_key", (q) =>
            q.eq("hospitalId", hospitalId).eq("capabilityKey", key),
          )
          .collect();
        for (const row of rows) {
          await ctx.db.patch(row._id, {
            status: status as never,
            provenance: "simulated",
            verified: false,
            reportedAt: now - minutes * 60_000,
            updatedAt: now,
          });
        }
      }
    }

    await setResource(close?._id, "icu_bed", 0, 12, "simulated", 6);
    await setSpecialist(close?._id, "cardiologist", "unavailable", "simulated", 6);
    await setCapability(close?._id, ["cath_lab"], "unavailable", 6);

    await setResource(ready?._id, "icu_bed", 6, 24, "simulated", 5);
    await setSpecialist(ready?._id, "cardiologist", "available", "simulated", 5);
    await setCapability(ready?._id, ["cath_lab", "ct_scanner", "blood_bank"], "available", 5);

    await setResource(unknown?._id, "icu_bed", null, null, "unknown", null);
    await setSpecialist(unknown?._id, "cardiologist", "unknown", "unknown", null);

    return { skipped: false, hospitals: hospitals.length };
  },
});

/**
 * Idempotent add-on seed: city profile + monsoon settings, weather and agency
 * integrations, partner agency directory, and the Thane / Navi Mumbai
 * hospitals from OpenStreetMap with simulated capacity rows.
 * Safe to run on an existing database; it only inserts what is missing.
 */
export const extras = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let settingsAdded = 0;
    for (const [key, value, description] of [...SETTINGS, ...EXPANSION_SETTINGS]) {
      const existing = await ctx.db
        .query("platformSettings")
        .withIndex("by_key", (q) => q.eq("key", key))
        .unique();
      if (existing) continue;
      await ctx.db.insert("platformSettings", { key, value, description, updatedAt: now });
      settingsAdded++;
    }

    let integrationsAdded = 0;
    for (const [key, name, category, provider, status, config, notes] of [
      ...INTEGRATIONS,
      ...EXPANSION_INTEGRATIONS,
    ]) {
      const existing = await ctx.db
        .query("integrations")
        .withIndex("by_key", (q) => q.eq("key", key))
        .unique();
      if (existing) continue;
      await ctx.db.insert("integrations", {
        key, name, category,
        provider: provider ?? undefined,
        status, config, notes, updatedAt: now,
      });
      integrationsAdded++;
    }

    let partnersAdded = 0;
    for (const p of PARTNERS) {
      const existing = await ctx.db
        .query("partnerAgencies")
        .withIndex("by_key", (q) => q.eq("key", p.key))
        .unique();
      if (existing) continue;
      await ctx.db.insert("partnerAgencies", {
        key: p.key,
        name: p.name,
        kind: p.kind,
        description: p.description,
        integrationStatus: p.integrationStatus,
        notes: p.notes,
        createdAt: now,
        updatedAt: now,
      });
      partnersAdded++;
    }

    const catalog = await ctx.db.query("capabilityCatalog").collect();
    const existingHospitals = await ctx.db.query("hospitals").collect();
    const names = new Set(existingHospitals.map((h) => h.name));
    let hospitalsAdded = 0;
    const retrievedAt = new Date(exp.retrievedAt).getTime() || now;

    for (const h of exp.hospitals) {
      if (names.has(h.name)) continue;
      names.add(h.name);

      const hospitalId = await ctx.db.insert("hospitals", {
        name: h.name,
        shortName: h.shortName,
        address: h.address,
        locality: h.city,
        city: h.city,
        lat: h.lat,
        lon: h.lon,
        locationProvenance: "real",
        hospitalType: h.hospitalType as never,
        hospitalTypeProvenance: "manual",
        sourceName: "OpenStreetMap",
        sourceRef: h.sourceRef,
        sourceRetrievedAt: retrievedAt,
        receivingStatus: "unknown",
        receivingStatusProvenance: "unknown",
        dataFeedType: "simulated",
        simFeedState: "online",
        simPinned: false,
        verificationStatus: "unverified",
        freshnessThresholdMinutes: 30,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });

      // Same deterministic simulated-capacity shape as the base seed.
      const seed = hash(hospitalId as unknown as string);
      const p1 = pct(seed, 1);
      const p2 = pct(seed, 7);
      const p3 = pct(seed, 13);
      const p4 = pct(seed, 29);
      const p5 = pct(seed, 41);
      const p6 = pct(seed, 53);
      const p7 = pct(seed, 67);
      const tier = h.hospitalType === "municipal" || h.hospitalType === "state_government" ? 1 : 0.75;

      for (const k of catalog.filter((c) => c.kind === "facility")) {
        let status = "unknown";
        switch (k.key) {
          case "emergency_dept": status = "available"; break;
          case "resuscitation_bay": status = p1 < 70 ? "available" : "limited"; break;
          case "cath_lab": status = p2 < 35 * tier ? "available" : p2 < 55 ? "limited" : "unavailable"; break;
          case "thrombolysis": status = p3 < 60 * tier ? "available" : "unavailable"; break;
          case "ct_scanner": status = p4 < 85 * tier ? "available" : p4 < 95 ? "limited" : "unavailable"; break;
          case "mri": status = p5 < 45 * tier ? "available" : "unavailable"; break;
          case "blood_bank": status = p6 < 80 * tier ? "available" : "limited"; break;
          case "operating_theatre": status = p7 < 75 * tier ? "available" : p7 < 90 ? "limited" : "unavailable"; break;
          case "trauma_team": status = p1 < 55 * tier ? "available" : "unavailable"; break;
          case "obstetric_theatre": status = p2 < 70 * tier ? "available" : "limited"; break;
          case "nicu": status = p3 < 50 * tier ? "available" : "unavailable"; break;
          case "dialysis": status = p4 < 60 * tier ? "available" : "unavailable"; break;
          case "burn_unit": status = p5 < 15 ? "available" : "unavailable"; break;
        }
        await ctx.db.insert("hospitalCapabilities", {
          hospitalId, capabilityKey: k.key, status: status as never,
          provenance: "simulated", verified: false,
          reportedAt: now - (p1 % 12) * 60_000, updatedAt: now,
        });
      }

      const bedValues: Record<string, number> = {
        icu_bed: Math.max(0, Math.round((p1 % 18) * (h.hospitalType === "municipal" ? 1.4 : 0.8))),
        hdu_bed: p2 % 10,
        general_bed: p3 % 40,
        ventilator: p1 % 8,
        isolation_bed: p2 % 5,
      };
      const bedTotals: Record<string, number> = {
        icu_bed: 24, hdu_bed: 12, general_bed: 60, ventilator: 10, isolation_bed: 6,
      };
      for (const k of catalog.filter((c) => c.kind === "bed")) {
        await ctx.db.insert("hospitalResources", {
          hospitalId, resourceKey: k.key,
          availableCount: bedValues[k.key], totalCount: bedTotals[k.key],
          provenance: "simulated", verified: false,
          reportedAt: now - (p2 % 15) * 60_000, updatedAt: now,
        });
      }

      for (const k of catalog.filter((c) => c.kind === "specialist")) {
        const p = pct(seed, 3);
        const q = pct(seed, 17);
        const r = pct(seed, 31);
        let status: string;
        if (["cardiologist", "neurologist", "trauma_surgeon", "obstetrician"].includes(k.key)) {
          const cutoff = h.hospitalType === "municipal" ? 62 : 45;
          status = p < cutoff ? "available" : p < 80 ? "on_call" : "unavailable";
        } else if (["neurosurgeon", "neuro_interventionist"].includes(k.key)) {
          status = q < 25 ? "available" : q < 45 ? "on_call" : "unavailable";
        } else if (k.key === "intensivist") {
          status = r < 70 ? "available" : r < 88 ? "on_call" : "unavailable";
        } else {
          status = q < 65 ? "available" : q < 85 ? "on_call" : "unavailable";
        }
        await ctx.db.insert("hospitalSpecialists", {
          hospitalId, specialtyKey: k.key, status: status as never,
          onDutyCount: p < 60 ? 1 : 0,
          provenance: "simulated", verified: false,
          reportedAt: now - (r % 20) * 60_000, updatedAt: now,
        });
      }

      for (const k of catalog.filter((c) => c.kind === "equipment")) {
        await ctx.db.insert("hospitalEquipment", {
          hospitalId, equipmentKey: k.key,
          status: pct(seed, 19) < 85 ? "operational" : "limited",
          availableCount: (pct(seed, 37) % 6) + 1, totalCount: 6,
          provenance: "simulated", verified: false,
          reportedAt: now - (pct(seed, 43) % 18) * 60_000, updatedAt: now,
        });
      }

      await ctx.db.patch(hospitalId, {
        receivingStatus: pct(seed, 5) < 88 ? "accepting" : "restricted",
        receivingStatusProvenance: "simulated",
        receivingStatusUpdatedAt: now - (pct(seed, 61) % 10) * 60_000,
        updatedAt: now,
      });
      hospitalsAdded++;
    }

    return {
      ok: true,
      settingsAdded,
      integrationsAdded,
      partnersAdded,
      hospitalsAdded,
      hospitals: exp.hospitals.length,
    };
  },
});

export const fleet = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("ambulances").first();
    if (existing) return { skipped: true };
    const orgs = await ctx.db.query("organizations").collect();
    const operator = orgs.find((o) => o.name === "Mumbai Ambulance Service (demo)");
    const now = Date.now();

    for (const [callSign, registration, category, equipment, baseName, lon, lat, ageMin, accuracy] of FLEET) {
      await ctx.db.insert("ambulances", {
        callSign,
        registration,
        operatorId: operator?._id,
        vehicleCategory: category as never,
        equipment,
        status: "available",
        baseName,
        baseLat: lat,
        baseLon: lon,
        lastLat: lat,
        lastLon: lon,
        lastLocationAt: now - ageMin * 60_000,
        lastLocationSource: "simulated",
        lastLocationAccuracyM: accuracy,
        gpsStatus: accuracy > 100 ? "degraded" : "ok",
        isSimulated: true,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    const ambulances = await ctx.db.query("ambulances").collect();
    const byCallSign = new Map(ambulances.map((a) => [a.callSign, a]));
    for (const [callSign, name, role, phone] of CREWS) {
      const amb = byCallSign.get(callSign);
      if (!amb) continue;
      await ctx.db.insert("ambulanceCrews", {
        ambulanceId: amb._id,
        memberName: name,
        crewRole: role,
        phone,
        isActive: true,
        createdAt: now,
      });
    }

    for (const amb of ambulances) {
      if (amb.lastLat === undefined || amb.lastLon === undefined) continue;
      for (let g = 1; g <= 3; g++) {
        await ctx.db.insert("ambulanceLocations", {
          ambulanceId: amb._id,
          lat: amb.lastLat,
          lon: amb.lastLon,
          recordedAt: now - g * 60_000,
          receivedAt: now - g * 60_000,
          source: "simulated",
          accuracyM: amb.lastLocationAccuracyM,
        });
      }
    }

    const offline = byCallSign.get("MH-01-AMB-15");
    if (offline) {
      await ctx.db.patch(offline._id, {
        status: "offline",
        gpsStatus: "lost",
        statusNote: "Radio silence since 22:40",
        updatedAt: now,
      });
    }
    const maintenance = byCallSign.get("MH-01-AMB-17");
    if (maintenance) {
      await ctx.db.patch(maintenance._id, {
        status: "out_of_service",
        statusNote: "Scheduled maintenance",
        updatedAt: now,
      });
    }
    return { skipped: false, ambulances: ambulances.length };
  },
});

export const seedDemoProfiles = internalMutation({
  args: {
    userId: v.string(),
    email: v.string(),
    fullName: v.string(),
    role: v.string(),
    organizationName: v.optional(v.string()),
    hospitalName: v.optional(v.string()),
    extraHospitalNames: v.optional(v.array(v.string())),
    crewCallSign: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const orgs = await ctx.db.query("organizations").collect();
    const org = args.organizationName
      ? orgs.find((o) => o.name === args.organizationName)
      : undefined;

    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        fullName: args.fullName,
        email: args.email,
        isDemo: true,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("profiles", {
        userId: args.userId,
        fullName: args.fullName,
        email: args.email,
        organizationId: org?._id,
        isActive: true,
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    const roleRow = await ctx.db
      .query("userRoles")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    if (!roleRow.some((r) => r.role === args.role)) {
      await ctx.db.insert("userRoles", {
        userId: args.userId,
        role: args.role as never,
        organizationId: org?._id,
        createdAt: now,
      });
    }

    for (const hospitalName of [
      ...(args.hospitalName ? [args.hospitalName] : []),
      ...(args.extraHospitalNames ?? []),
    ]) {
      const hospital = await ctx.db
        .query("hospitals")
        .withIndex("by_name", (q) => q.eq("name", hospitalName))
        .unique();
      if (!hospital) continue;
      const link = await ctx.db
        .query("hospitalUsers")
        .withIndex("by_user", (q) => q.eq("userId", args.userId))
        .collect();
      if (link.some((l) => l.hospitalId === hospital._id)) continue;
      await ctx.db.insert("hospitalUsers", {
        userId: args.userId,
        hospitalId: hospital._id,
        title: args.role === "hospital_admin" ? "Emergency Department Head" : "Emergency Physician",
        createdAt: now,
      });
    }

    if (args.crewCallSign) {
      const ambulance = await ctx.db
        .query("ambulances")
        .withIndex("by_call_sign", (q) => q.eq("callSign", args.crewCallSign as string))
        .unique();
      if (ambulance) {
        const crews = await ctx.db
          .query("ambulanceCrews")
          .withIndex("by_ambulance", (q) => q.eq("ambulanceId", ambulance._id))
          .collect();
        const paramedic = crews.find(
          (c) => c.crewRole === "paramedic" && c.userId === undefined,
        );
        if (paramedic) {
          await ctx.db.patch(paramedic._id, { userId: args.userId });
        }
      }
    }
    return { ok: true };
  },
});

const DEMO_ACCOUNTS: Array<{
  email: string;
  name: string;
  role: string;
  org?: string;
  hospital?: string;
  extraHospitals?: string[];
  crew?: string;
}> = [
  { email: "admin@goldenhour.demo", name: "Aarav Mehta", role: "super_admin", org: "Golden Hour Control" },
  { email: "dispatcher@goldenhour.demo", name: "Priya Nair", role: "dispatcher", org: "Mumbai Emergency Dispatch (demo)" },
  { email: "hospital.admin@goldenhour.demo", name: "Dr. Rohan Deshpande", role: "hospital_admin", hospital: "Kokilaben Dhirubhai Ambani Hospital", extraHospitals: ["Dr. R.N. Cooper Municipal General Hospital"] },
  { email: "hospital.team@goldenhour.demo", name: "Dr. Ananya Iyer", role: "hospital_emergency_team", hospital: "Kokilaben Dhirubhai Ambani Hospital", extraHospitals: ["Dr. R.N. Cooper Municipal General Hospital"] },
  { email: "crew@goldenhour.demo", name: "Vikram Patil", role: "ambulance_crew", org: "Mumbai Ambulance Service (demo)", crew: "MH-01-AMB-07" },
];

export const run = internalAction({
  args: { demoPassword: v.string() },
  handler: async (ctx, { demoPassword }) => {
    if (demoPassword.length < 8) {
      throw new ConvexError("Demo password must be at least 8 characters");
    }
    const created: string[] = [];
    await ctx.runMutation(internal.seed.referenceData, {});
    await ctx.runMutation(internal.seed.capacity, {});
    await ctx.runMutation(internal.seed.fleet, {});

    for (const account of DEMO_ACCOUNTS) {
      const existing = await ctx.runQuery(internal.seed.findProfile, {
        email: account.email,
      });
      let userId: string;
      if (existing) {
        userId = existing.userId;
      } else {
        const result = await ctx.runMutation(
          api.auth.signUpWithUsernamePassword,
          { username: account.email, password: demoPassword },
        );
        if (result.status !== "complete") {
          throw new ConvexError(
            `Could not create ${account.email}: ${JSON.stringify(result.userError)}`,
          );
        }
        userId = result.tokens.userId;
        created.push(account.email);
      }
      await ctx.runMutation(internal.seed.seedDemoProfiles, {
        userId,
        email: account.email,
        fullName: account.name,
        role: account.role,
        organizationName: account.org,
        hospitalName: account.hospital,
        extraHospitalNames: account.extraHospitals,
        crewCallSign: account.crew,
      });
    }

    await ctx.runMutation(internal.seed.history, {});
    return { ok: true, created };
  },
});

export const findProfile = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    return profile ? { userId: profile.userId } : null;
  },
});

export const history = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("emergencyCases").first();
    if (existing) return { skipped: true };

    const [wards, hospitals, ambulances, templates, roles, profiles] =
      await Promise.all([
        ctx.db.query("wards").collect(),
        ctx.db.query("hospitals").collect(),
        ctx.db.query("ambulances").collect(),
        ctx.db.query("requirementTemplates").collect(),
        ctx.db.query("userRoles").collect(),
        ctx.db.query("profiles").collect(),
      ]);

    const dispatcherRole = roles.find((r) => r.role === "dispatcher");
    const dispatcherId = dispatcherRole?.userId;
    const dispatcherName =
      profiles.find((p) => p.userId === dispatcherId)?.fullName ?? "Priya Nair";
    const dispatcherLabel = `${dispatcherName} (dispatcher)`;
    const now = Date.now();
    const categories = ["cardiac", "stroke", "trauma", "road_accident", "obstetric", "general_critical"];
    const statusFor = (seed: number) => {
      const n = seed % 100;
      if (n < 74) return "CLOSED";
      if (n < 82) return "HANDOFF_COMPLETED";
      if (n < 88) return "EN_ROUTE_TO_HOSPITAL";
      if (n < 92) return "PATIENT_ONBOARD";
      if (n < 96) return "EN_ROUTE_TO_SCENE";
      if (n < 99) return "AMBULANCE_ASSIGNED";
      return "CANCELLED";
    };
    const wardsWithCentroid = wards.filter(
      (w) => w.centroidLat !== undefined && w.centroidLon !== undefined,
    );

    for (let i = 1; i <= 140; i++) {
      const seed = hash(`case${i}`);
      const category = categories[seed % 6];
      const created = now - (seed % 720) * 3600_000 - (seed % 60) * 60_000;
      const status = statusFor(seed);

      const ward = [...wardsWithCentroid].sort(
        (a, b) => hash(`w${i}${a.code}`) - hash(`w${i}${b.code}`),
      )[0];
      if (!ward) continue;
      const lat = (ward.centroidLat as number) + ((seed % 200) - 100) / 20000;
      const lon = (ward.centroidLon as number) + (((seed / 7) % 200) - 100) / 20000;

      const hospital =
        [...hospitals]
          .filter((h) => haversineM({ lat, lon }, { lat: h.lat, lon: h.lon }) <= 9000)
          .sort((a, b) => hash(`h${i}${a._id}`) - hash(`h${i}${b._id}`))[0];
      const ambulance =
        [...ambulances].sort((a, b) => hash(`a${i}${a._id}`) - hash(`a${i}${b._id}`))[0];

      const date = new Date(created + 5.5 * 3600_000);
      const yy = String(date.getUTCFullYear()).slice(2);
      const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(date.getUTCDate()).padStart(2, "0");
      const number = `GH-${yy}${mm}${dd}-${String(9000 + i).padStart(4, "0")}`;
      const min = (m: number) => created + m * 60_000;
      const reachedScene = ["EN_ROUTE_TO_SCENE", "PATIENT_ONBOARD", "EN_ROUTE_TO_HOSPITAL", "ARRIVED", "HANDOFF_COMPLETED", "CLOSED"].includes(status);
      const onboard = ["PATIENT_ONBOARD", "EN_ROUTE_TO_HOSPITAL", "ARRIVED", "HANDOFF_COMPLETED", "CLOSED"].includes(status);
      const toHospital = ["EN_ROUTE_TO_HOSPITAL", "ARRIVED", "HANDOFF_COMPLETED", "CLOSED"].includes(status);
      const arrived = ["ARRIVED", "HANDOFF_COMPLETED", "CLOSED"].includes(status);
      const handoff = ["HANDOFF_COMPLETED", "CLOSED"].includes(status);

      const caseId = await ctx.db.insert("emergencyCases", {
        caseNumber: number,
        status: status as never,
        category: category as never,
        acuity: seed % 10 < 5 ? "critical" : seed % 10 < 8 ? "serious" : "stable",
        lat,
        lon,
        incidentAddress: `Simulated incident point, ${ward.code} Ward`,
        wardCode: ward.code,
        locality: undefined,
        locationSource: "seed",
        locationConfirmed: true,
        patientAgeYears: 20 + (seed % 60),
        patientAgeGroup: seed % 5 === 0 ? "older_adult" : "adult",
        patientSex: seed % 2 === 0 ? "male" : "female",
        description: `Simulated ${category.replace(/_/g, " ")} presentation for analytics.`,
        reportedSymptoms: [],
        requirementsConfirmed: true,
        provenance: "simulated",
        isSimulated: true,
        createdBy: dispatcherId,
        createdAt: created,
        updatedAt: min(20),
        triagedAt: min(1),
        matchingStartedAt: ["NEW", "TRIAGED", "CANCELLED"].includes(status) ? undefined : min(2),
        hospitalSelectedAt: ["NEW", "TRIAGED", "MATCHING", "CANCELLED", "AMBULANCE_ASSIGNED"].includes(status) ? undefined : min(4),
        ambulanceAssignedAt: ["NEW", "TRIAGED", "MATCHING", "HOSPITAL_SELECTED", "CANCELLED"].includes(status) ? undefined : min(5),
        enRouteSceneAt: reachedScene ? min(6) : undefined,
        atSceneAt: onboard ? min(14) : undefined,
        patientOnboardAt: onboard ? min(14) : undefined,
        enRouteHospitalAt: toHospital ? min(18) : undefined,
        arrivedHospitalAt: arrived ? min(31) : undefined,
        handoffCompletedAt: handoff ? min(33) : undefined,
        closedAt: status === "CLOSED" ? min(40) : undefined,
        cancelledAt: status === "CANCELLED" ? min(8) : undefined,
        destinationHospitalId: status === "CANCELLED" ? undefined : hospital?._id,
        currentAmbulanceId: ["EN_ROUTE_TO_SCENE", "PATIENT_ONBOARD", "EN_ROUTE_TO_HOSPITAL", "ARRIVED"].includes(status) ? ambulance?._id : undefined,
        currentEtaAt: toHospital || arrived ? min(31) : undefined,
      });

      for (const t of templates.filter((t) => t.category === category)) {
        await ctx.db.insert("emergencyRequirements", {
          caseId,
          capabilityKey: t.capabilityKey,
          requirementLevel: t.requirementLevel,
          minQuantity: t.minQuantity,
          source: "template",
          confirmed: true,
          confirmedAt: min(1),
          createdAt: created,
        });
      }

      await ctx.db.insert("emergencyCaseEvents", {
        caseId,
        eventType: "case_created",
        toStatus: "NEW",
        actorId: dispatcherId,
        actorLabel: dispatcherLabel,
        payload: {},
        createdAt: created,
      });
      await ctx.db.insert("emergencyCaseEvents", {
        caseId,
        eventType: "status_change",
        toStatus: status as never,
        actorId: dispatcherId,
        actorLabel: dispatcherLabel,
        payload: {},
        createdAt: min(2),
      });

      if (status !== "CANCELLED" && hospital) {
        await ctx.db.insert("emergencyAssignments", {
          caseId,
          hospitalId: hospital._id,
          status: ["HOSPITAL_SELECTED", "AMBULANCE_ASSIGNED", "EN_ROUTE_TO_SCENE", "PATIENT_ONBOARD", "EN_ROUTE_TO_HOSPITAL", "ARRIVED"].includes(status) ? "approved" : "completed",
          rank: 1,
          eligibility: "eligible",
          etaMinutes: 8 + (seed % 20),
          matchSnapshot: {},
          readinessSnapshot: {},
          approvedBy: dispatcherId,
          approvedAt: min(4),
          confirmedAt: min(5),
          updatedAt: min(5),
        });
        await ctx.db.insert("hospitalIncomingCases", {
          hospitalId: hospital._id,
          caseId,
          status: handoff ? "handed_over" : "expected",
          etaAt: min(31),
          createdAt: min(4),
          updatedAt: min(4),
        });
      }

      if (!["NEW", "TRIAGED", "MATCHING", "HOSPITAL_SELECTED", "CANCELLED"].includes(status) && ambulance) {
        await ctx.db.insert("ambulanceAssignments", {
          caseId,
          ambulanceId: ambulance._id,
          status: handoff ? "completed" : "accepted",
          recommended: true,
          recommendation: {},
          etaToSceneMinutes: 3 + (seed % 9),
          approvedBy: dispatcherId,
          createdAt: min(5),
          acceptedAt: min(6),
          completedAt: handoff ? min(33) : undefined,
        });
      }

      if (toHospital && hospital) {
        await ctx.db.insert("preAlerts", {
          caseId,
          hospitalId: hospital._id,
          status: handoff ? "ACCEPTED" : "PREPARING",
          version: 1,
          clinicalSummary: "Simulated pre-alert summary.",
          requiredFacilities: [],
          requiredSpecialists: [],
          etaAt: min(31),
          createdBy: dispatcherId,
          createdAt: min(18),
          sentAt: min(18),
          deliveredAt: min(18),
          acknowledgedAt: min(20),
          acceptedAt: min(20),
          updatedAt: min(20),
        });
      }

      if (!["NEW", "TRIAGED", "MATCHING", "HOSPITAL_SELECTED", "CANCELLED"].includes(status)) {
        await ctx.db.insert("routeSnapshots", {
          caseId,
          leg: "to_hospital",
          provider: "osrm_public",
          profile: "driving",
          distanceM: 3000 + (seed % 9000),
          durationS: 600 + (seed % 1800),
          etaAt: min(31),
          alternatives: [],
          hazardsConsidered: [],
          trafficAware: false,
          confidence: "medium",
          isCurrent: true,
          source: "simulated",
          computedAt: min(18),
          requestedBy: dispatcherId,
        });
      }
    }
    return { skipped: false };
  },
});
