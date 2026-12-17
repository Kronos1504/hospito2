#!/usr/bin/env python3
"""
Generates supabase/seed/01_reference.sql from the real OpenStreetMap extracts in data/raw/.

REAL (OpenStreetMap, ODbL):
  - BMC ward boundaries (24 wards) + centroids
  - Named localities
  - Arterial corridor geometry (WEH, EEH, LBS Marg, JVLR, Sion-Panvel, SCLR, Andheri-Kurla Rd)
  - Hospital names, coordinates and OSM identifiers

SIMULATED (explicitly labelled provenance='simulated' in the database):
  - bed counts, specialist rosters, equipment status, receiving status

No real hospital's capacity is invented as fact; every simulated row is badged.
"""
import json, os, re, math

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "..", "data", "raw")
OUT = os.path.join(HERE, "..", "supabase", "seed")
os.makedirs(OUT, exist_ok=True)
RETRIEVED = "2026-12-11T09:55:00Z"


def q(s):
    if s is None:
        return "null"
    return "'" + str(s).replace("'", "''") + "'"


def load(name):
    with open(os.path.join(RAW, name), encoding="utf-8") as f:
        return json.load(f)


# ------------------------------------------------------------------ wards
wards = []
for wf in sorted(os.listdir(os.path.join(RAW, "wards"))):
    if not wf.endswith(".json"):
        continue
    data = json.load(open(os.path.join(RAW, "wards", wf), encoding="utf-8"))
    pick = next((d for d in data
                 if d.get("category") == "boundary"
                 and d.get("geojson", {}).get("type") in ("Polygon", "MultiPolygon")), None)
    if not pick:
        continue
    gj = pick["geojson"]
    if gj["type"] == "Polygon":
        gj = {"type": "MultiPolygon", "coordinates": [gj["coordinates"]]}
    gj = {"type": "MultiPolygon",
          "coordinates": [[[[round(x, 5), round(y, 5)] for x, y in ring] for ring in poly]
                          for poly in gj["coordinates"]]}
    m = re.search(r"Mumbai Zone (\d+)", pick.get("display_name", ""))
    wards.append({
        "code": pick["name"].replace(" Ward", "").strip(),
        "name": pick["name"],
        "zone": ("Zone " + m.group(1)) if m else None,
        "geojson": gj,
        "osm": f"{pick['osm_type']}/{pick['osm_id']}",
    })

# ------------------------------------------------------------- localities
localities, seen = [], set()
for el in load("osm-localities.json")["elements"]:
    t = el.get("tags", {})
    nm, lat, lon = t.get("name"), el.get("lat"), el.get("lon")
    if not nm or lat is None or lon is None or nm in seen:
        continue
    seen.add(nm)
    localities.append({"name": nm, "type": t.get("place"), "lat": lat, "lon": lon,
                       "osm": f"{el['type'][0]}{el['id']}"})

# -------------------------------------------------------------- corridors
CORRIDORS = [
    ("weh", "Western Express Highway", r"^Western Express Highway$"),
    ("eeh", "Eastern Express Highway", r"^Eastern Express Highway$"),
    ("lbs", "Lal Bahadur Shastri Marg (LBS Marg)", r"^(Lal Bahadur Shastri Marg|LBS Marg)$"),
    ("jvlr", "Jogeshwari-Vikhroli Link Road (JVLR)", r"^Jogeshwari.?Vikhroli Link Road$"),
    ("sion_panvel", "Sion-Panvel Highway", r"^Sion.?Panvel Highway"),
    ("sclr", "Santacruz-Chembur Link Road (SCLR)", r"SCLR|Santacruz.?Chembur"),
    ("andheri_kurla", "Mathuradas Vasanji Road (Andheri-Kurla Road)", r"^Mathuradas Vasanji Road"),
]
corridors = {}
for key, label, pat in CORRIDORS:
    lines = []
    for el in load("osm-corridors.json")["elements"]:
        if not re.search(pat, el.get("tags", {}).get("name", ""), re.I):
            continue
        geom = el.get("geometry") or []
        if len(geom) < 2:
            continue
        pts = ", ".join(f"{p['lon']:.6f} {p['lat']:.6f}" for p in geom)
        lines.append(f"LINESTRING({pts})")
    if lines:
        corridors[key] = (label, lines)

# -------------------------------------------------------------- hospitals
# Curated acute-care selection: OSM name pattern -> (display name, tier).
# tier only drives the SIMULATED capacity profile.
PICKS = [
    (r"^Lokmanya Tilak (Municipal General )?Hospital$|^L\.?T\.?Muncipal|^Sion Hospital$", "Lokmanya Tilak Municipal General Hospital (Sion)", "major_municipal"),
    (r"King Edward|^KEM", "King Edward Memorial (KEM) Hospital", "major_municipal"),
    (r"B\.?Y\.?L\.? Nair|^Nair Hospital$", "B.Y.L. Nair Charitable Hospital", "major_municipal"),
    (r"^J\.? ?J\.? Hospital", "J. J. Hospital", "major_municipal"),
    (r"^St George Hospital", "St George Hospital", "major_municipal"),
    (r"^Cama (and Albless )?Hospital", "Cama and Albless Hospital", "specialty"),
    (r"Nowrosjee Wadia", "Nowrosjee Wadia Maternity Hospital", "specialty"),
    (r"^Kasturba Hospital", "Kasturba Hospital for Infectious Diseases", "specialty"),
    (r"^Rajawadi Hospital", "Rajawadi Hospital", "major_municipal"),
    (r"K ?B Bhabha", "K B Bhabha Municipal General Hospital", "major_municipal"),
    (r"V\.?N\.? Desai", "V.N. Desai Municipal General Hospital", "major_municipal"),
    (r"M\.?W\.? Desai", "M.W. Desai Municipal General Hospital", "major_municipal"),
    (r"^Shatabdi Hospital", "Shatabdi Hospital", "major_municipal"),
    (r"Balasaheb Thackerey Trauma|Hindu Hruday", "Hindu Hruday Samrat Balasaheb Thackeray Trauma Care", "trauma"),
    (r"^Bombay Hospital", "Bombay Hospital & Medical Research Centre", "major_private"),
    (r"^Jaslok", "Jaslok Hospital and Research Centre", "major_private"),
    (r"Breach Candy|ब्रीच", "Breach Candy Hospital", "major_private"),
    (r"^Saifee Hospital", "Saifee Hospital", "major_private"),
    (r"Sir H\.? ?N\.?", "Sir H. N. Reliance Foundation Hospital", "major_private"),
    (r"^Lilavati", "Lilavati Hospital and Research Centre", "major_private"),
    (r"^Holy Family Hospital", "Holy Family Hospital", "mid_private"),
    (r"S\.?L\.? Raheja", "S.L. Raheja Hospital", "mid_private"),
    (r"^Hinduja Hospital$", "P.D. Hinduja National Hospital", "major_private"),
    (r"^Nanavati", "Nanavati Max Super Speciality Hospital", "major_private"),
    (r"^Kokilaben", "Kokilaben Dhirubhai Ambani Hospital", "major_private"),
    (r"^Holy Spirit Hospital", "Holy Spirit Hospital", "mid_private"),
    (r"SevenHills", "SevenHills Reliance Foundation Hospital", "major_private"),
    (r"^Asian Heart Institute", "Asian Heart Institute", "cardiac"),
    (r"^Guru Nanak Hospital", "Guru Nanak Hospital", "mid_private"),
    (r"^Sushrut Hospital and Research", "Sushrut Hospital and Research Centre", "mid_private"),
    (r"^Surana Sethia", "Surana Sethia Hospital and Research Centre", "mid_private"),
    (r"^Godrej Memorial", "Godrej Memorial Hospital", "mid_private"),
    (r"Fortis Hospital", "Fortis Hospital Mulund", "major_private"),
    (r"^Hiranandani Hospital", "Dr. L. H. Hiranandani Hospital", "major_private"),
    (r"^Jupiter Hospital$", "Jupiter Hospital Thane", "major_private"),
    (r"^Bethany Hospital", "Bethany Hospital", "mid_private"),
    (r"^Kaushalya Medical", "Kaushalya Medical Foundation Trust Hospital", "mid_private"),
    (r"^Chhatrapati Shivaji Hospital", "Chhatrapati Shivaji Maharaj Hospital, Kalwa", "major_municipal"),
    (r"^Civil Hospital", "Civil Hospital Thane", "major_municipal"),
    (r"^Apollo Hospitals - Navi Mumbai", "Apollo Hospitals Navi Mumbai", "major_private"),
    (r"^MGM Hospital$|Mahatma Gandhi Mission", "MGM Hospital Vashi", "mid_private"),
    (r"Dr\.? D\.?Y\.? Patil", "Dr. D.Y. Patil Hospital and Research Centre", "major_private"),
    (r"^NMMC Hospital$", "NMMC Hospital Vashi", "major_municipal"),
    (r"^NMMC MCH Airoli", "NMMC MCH Airoli", "major_municipal"),
    (r"Cooper General Hospital", "Dr. R.N. Cooper Municipal General Hospital", "major_municipal"),
    (r"Saboo Siddique", "M.H. Saboo Siddique Maternity and General Hospital", "mid_private"),
    (r"^Masina Hospital", "Masina Hospital", "mid_private"),
    (r"^Gleneagles", "Gleneagles Hospital Mumbai", "major_private"),
    (r"Tata Memorial", "Tata Memorial Hospital", "specialty"),
    (r"Wockhardt Hospitals, South Mumbai", "Wockhardt Hospitals South Mumbai", "mid_private"),
    (r"Dr Bhatia.s Hospital, Bhandup", "Dr. Bhatia's Hospital, Bhandup", "mid_private"),
    (r"^Criticare Multispeciality", "Criticare Multispeciality Hospital, Andheri", "mid_private"),
    (r"^Zen Multi Speciality", "Zen Multi Speciality Hospital", "mid_private"),
    (r"^Thunga Hospital$", "Thunga Hospital, Malad", "mid_private"),
    (r"^Apex Hospital, Mumbai", "Apex Hospital, Borivali", "mid_private"),
    (r"^Karuna Hospital", "Karuna Hospital, Borivali", "mid_private"),
    (r"^Bhaktivedanta Hospital", "Bhaktivedanta Hospital, Mira Road", "mid_private"),
    (r"^Suchak Hospital", "Suchak Hospital, Malad", "mid_private"),
    (r"^Siddarth Municipal", "Siddharth Municipal General Hospital, Goregaon", "major_municipal"),
    (r"^Sujay Hospital", "Sujay Hospital, Vile Parle", "mid_private"),
    (r"^Aseem Orthopaedic", "Aseem Orthopaedic Hospital", "mid_private"),
    (r"^Sai Sparsh", "Sai Sparsh Maternity and Nursing Home", "mid_private"),
    (r"^Sanghvi Maternity", "Sanghvi Maternity and Surgical Hospital", "mid_private"),
    (r"^Navjivan Hospital", "Navjivan Hospital", "mid_private"),
    (r"^Oscar hospital charkop", "Oscar Hospital, Charkop", "mid_private"),
    (r"^Radhakrishna Hospital", "Radhakrishna Hospital", "mid_private"),
    (r"^Dr Kasbekar Sterling", "Dr. Kasbekar Sterling Hospital", "mid_private"),
    (r"^Dr\. Usha Hospital", "Dr. Usha Hospital", "mid_private"),
    (r"^Chandraganga Hospital", "Chandraganga Hospital, Mulund", "mid_private"),
    (r"^Aayush Hospital", "Aayush Hospital, Thane", "mid_private"),
    (r"^Neeta Ambani", "Neeta Ambani Hospital", "mid_private"),
    (r"^Sukam Hospital", "Sukam Hospital, Panvel", "mid_private"),
    (r"^Aasha Hospital", "Aasha Hospital, Kamothe", "mid_private"),
    (r"^Chirayu Hospital", "Chirayu Hospital, Kamothe", "mid_private"),
    (r"^Noble Hospital", "Noble Hospital, Thane", "mid_private"),
    (r"^Jupiter Hospital$", "Jupiter Hospital, Navi Mumbai", "major_private"),
    (r"^Apollo Spectra", "Apollo Spectra Hospital, Chembur", "mid_private"),
    (r"^Zynova Heart", "Zynova Heart Hospital, Ghatkopar", "cardiac"),
    (r"^Satyam Multispeciality", "Satyam Multispeciality Hospital and Trauma Centre", "trauma"),
    (r"^Criti Care Iccu", "Criti Care ICU, Multispeciality and Trauma Centre", "trauma"),
    (r"^Dr\.Mahajan Hospital", "Dr. Mahajan Hospital and Industrial Trauma Center", "trauma"),
    (r"^Renuka Hospital", "Renuka Hospital and ICU", "mid_private"),
    (r"^Ashoka General Hospital", "Ashoka General Hospital ICCU and Maternity Home", "mid_private"),
    (r"^Sanjeevani Surgical", "Sanjeevani Surgical and General Hospital", "mid_private"),
    (r"^Lifeline Hospital, Mumbai", "Lifeline Hospital, Malad", "mid_private"),
    (r"^Surana Hospital and Research", "Surana Hospital and Research Centre, Malad", "mid_private"),
    (r"Ruby Hospital", "Dr. Bhatia's Ruby Hospital, Bhandup", "mid_private"),
    (r"^Sushrut Maternity", "Sushrut Maternity and Surgical Nursing Home", "mid_private"),
    (r"^Meeti Lifeline", "Meeti Lifeline Hospital", "mid_private"),
    (r"^Apex Multispeciality", "Apex Multispeciality Hospital and ICU", "mid_private"),
    (r"^Shah Lifeline", "Shah Lifeline Hospital and Heart Institute", "cardiac"),
    (r"^Vedant Hospital|^Hospital Vedant", "Vedant Hospital", "mid_private"),
    (r"^Dr Chauhans Sanjeevani", "Dr. Chauhan's Sanjeevani Hospital", "mid_private"),
    (r"^Saidhanhospital", "Saidhan Hospital ICCU and Eye Care", "mid_private"),
    (r"^Aniket Nursing Home", "Aniket Nursing Home", "mid_private"),
    (r"^Radha Krishna Hospital", "Radha Krishna Hospital", "mid_private"),
    (r"^Ameeta Patil", "Ameeta Patil Nursing Home", "mid_private"),
    (r"^sanjeevan hospital", "Sanjeevan Hospital, Dadar", "mid_private"),
    (r"^Hyat Hosptal|^Hyat Hospital", "Hyat Hospital", "mid_private"),
    (r"^goel hospital", "Goel Hospital", "mid_private"),
    (r"^siddiqui$", "Siddiqui Hospital", "mid_private"),
    (r"^Prince Aly Khan", "Prince Aly Khan Hospital", "mid_private"),
    (r"^Dawood Multispeciality", "Dawood Multispeciality Nursing Home", "mid_private"),
    (r"^umerkhadi hospital", "Umerkhadi Hospital", "mid_private"),
    (r"^General Hospital, Janabai", "General Hospital, Janabai Rokade", "mid_private"),
    (r"^Ramakrishna Mission Hospital", "Ramakrishna Mission Hospital", "mid_private"),
    (r"^MGM Hospital$", "MGM Hospital, Kamothe", "mid_private"),
    (r"^Reliance Hospital$", "Reliance Hospital, Koparkhairane", "mid_private"),
    (r"^Sushrut Hospital$", "Sushrut Hospital, Borivali", "mid_private"),
    (r"^Wockhardt Hospital$", "Wockhardt Hospital, Mira Road", "mid_private"),
    (r"^Apex Kidney Care", "Apex Kidney Care", "mid_private"),
    (r"^Zen Hospital$", "Zen Hospital, Chembur", "mid_private"),
    (r"^Criticare Superspeciality", "Criticare Superspeciality Hospital, Thane", "mid_private"),
    (r"^Neoplus Criticare", "Neoplus Criticare Children Hospital", "mid_private"),
    (r"^Oscar Hospital$", "Oscar Hospital", "mid_private"),
    (r"^Dr\. Vora", "Dr. Vora's Premature Critical Care and General Hospital", "mid_private"),
    (r"^Ashirwad Critical", "Ashirwad Critical Care Unit", "mid_private"),
    (r"^Unnati Critical", "Unnati Critical Care Unit", "mid_private"),
    (r"^Chetna Critical", "Chetna Critical Care Unit", "mid_private"),
    (r"^Neon Critical", "Neon Critical Care", "mid_private"),
    (r"^Sai Samarth", "Sai Samarth Hospital Accident & Trauma Care Centre", "trauma"),
    (r"^Criticare Lifeline", "Criticare Lifeline Hospital, Kamothe", "mid_private"),
    (r"^Kamothe Criticare", "Kamothe Criticare Hospital", "mid_private"),
    (r"^Galaxy Criticare", "Galaxy Criticare Hospital", "mid_private"),
    (r"^Dr\. Alat", "Dr. Alat's Sushrut Multispeciality Hospital", "mid_private"),
    (r"^Healing Hands Clinic", "Healing Hands Clinic, Vashi", "mid_private"),
    (r"^Dr\. Parikhs", "Dr. Parikh's Nursing Home and ICCU, Vashi", "mid_private"),
    (r"^Sanjeevani Chandrabhan", "Sanjeevani Chandrabhan Agrawal Charitable Trust Hospital", "mid_private"),
    (r"^Sushrut Hospital and Research", "Sushrut Hospital and Research Centre", "mid_private"),
    (r"^Siddharth Municipal", "Siddharth Municipal Hospital", "major_municipal"),
    (r"^Anand Nagar|^Sanghvi", "Sanghvi Maternity and Surgical Hospital", "mid_private"),
    (r"^Sai Sparsh Maternity", "Sai Sparsh Maternity and Nursing Home", "mid_private"),
    (r"^Navjivan", "Navjivan Hospital", "mid_private"),
    (r"^Vedant", "Vedant Hospital", "mid_private"),
    (r"^Ashoka", "Ashoka General Hospital ICCU and Maternity Home", "mid_private"),
    (r"^Renuka", "Renuka Hospital and ICU", "mid_private"),
    (r"^Radha Krishna", "Radha Krishna Hospital", "mid_private"),
    (r"^Dr\. Usha", "Dr. Usha Hospital", "mid_private"),
    (r"^Chandraganga", "Chandraganga Hospital, Mulund", "mid_private"),
    (r"^Aayush", "Aayush Hospital, Thane", "mid_private"),
    (r"^Noble", "Noble Hospital, Thane", "mid_private"),
    (r"^Sukam", "Sukam Hospital, Panvel", "mid_private"),
    (r"^Aasha", "Aasha Hospital, Kamothe", "mid_private"),
    (r"^Chirayu", "Chirayu Hospital, Kamothe", "mid_private"),
    (r"^Sujay", "Sujay Hospital, Vile Parle", "mid_private"),
    (r"^Aseem", "Aseem Orthopaedic Hospital", "mid_private"),
    (r"^Karuna", "Karuna Hospital, Borivali", "mid_private"),
    (r"^Suchak", "Suchak Hospital, Malad", "mid_private"),
    (r"^Bhaktivedanta", "Bhaktivedanta Hospital, Mira Road", "mid_private"),
    (r"^Thunga", "Thunga Hospital, Malad", "mid_private"),
    (r"^Apex Hospital", "Apex Hospital, Borivali", "mid_private"),
    (r"^Criticare Multispeciality", "Criticare Multispeciality Hospital, Andheri", "mid_private"),
    (r"^Zen Multi", "Zen Multi Speciality Hospital", "mid_private"),
    (r"^Dr Kasbekar", "Dr. Kasbekar Sterling Hospital", "mid_private"),
    (r"^Oscar hospital", "Oscar Hospital, Charkop", "mid_private"),
    (r"^Radhakrishna", "Radhakrishna Hospital", "mid_private"),
    (r"^Neeta Ambani", "Neeta Ambani Hospital", "mid_private"),
    (r"^Jupiter Hospital", "Jupiter Hospital, Navi Mumbai", "major_private"),
    (r"^Satyam", "Satyam Multispeciality Hospital and Trauma Centre", "trauma"),
    (r"^Criti Care", "Criti Care ICU, Multispeciality and Trauma Centre", "trauma"),
    (r"^Dr\.Mahajan", "Dr. Mahajan Hospital and Industrial Trauma Center", "trauma"),
    (r"^Zynova", "Zynova Heart Hospital, Ghatkopar", "cardiac"),
    (r"^Shah Lifeline", "Shah Lifeline Hospital and Heart Institute", "cardiac"),
    (r"^Asian Heart", "Asian Heart Institute", "cardiac"),
    (r"^Apollo Spectra", "Apollo Spectra Hospital, Chembur", "mid_private"),
    (r"^Sushrut Maternity", "Sushrut Maternity and Surgical Nursing Home", "mid_private"),
    (r"^Meeti Lifeline", "Meeti Lifeline Hospital", "mid_private"),
    (r"^Apex Multispeciality", "Apex Multispeciality Hospital and ICU", "mid_private"),
    (r"^Dr Chauhans", "Dr. Chauhan's Sanjeevani Hospital", "mid_private"),
    (r"^Saidhanhospital", "Saidhan Hospital ICCU and Eye Care", "mid_private"),
    (r"^Aniket", "Aniket Nursing Home", "mid_private"),
    (r"^Ameeta", "Ameeta Patil Nursing Home", "mid_private"),
    (r"^sanjeevan", "Sanjeevan Hospital, Dadar", "mid_private"),
    (r"^Hyat", "Hyat Hospital", "mid_private"),
    (r"^goel", "Goel Hospital", "mid_private"),
    (r"^siddiqui", "Siddiqui Hospital", "mid_private"),
    (r"^Dawood", "Dawood Multispeciality Nursing Home", "mid_private"),
    (r"^umerkhadi", "Umerkhadi Hospital", "mid_private"),
    (r"^General Hospital, Janabai", "General Hospital, Janabai Rokade", "mid_private"),
    (r"^Ramakrishna", "Ramakrishna Mission Hospital", "mid_private"),
    (r"^Reliance Hospital", "Reliance Hospital, Koparkhairane", "mid_private"),
    (r"^Sushrut Hospital$", "Sushrut Hospital, Borivali", "mid_private"),
    (r"^Wockhardt Hospital$", "Wockhardt Hospital, Mira Road", "mid_private"),
    (r"^Apex Kidney", "Apex Kidney Care", "mid_private"),
    (r"^Zen Hospital", "Zen Hospital, Chembur", "mid_private"),
    (r"^Criticare Superspeciality", "Criticare Superspeciality Hospital, Thane", "mid_private"),
    (r"^Neoplus", "Neoplus Criticare Children Hospital", "mid_private"),
    (r"^Oscar Hospital$", "Oscar Hospital", "mid_private"),
    (r"^Dr\. Vora", "Dr. Vora's Premature Critical Care and General Hospital", "mid_private"),
    (r"^Ashirwad", "Ashirwad Critical Care Unit", "mid_private"),
    (r"^Unnati", "Unnati Critical Care Unit", "mid_private"),
    (r"^Chetna", "Chetna Critical Care Unit", "mid_private"),
    (r"^Neon", "Neon Critical Care", "mid_private"),
    (r"^Sai Samarth", "Sai Samarth Hospital Accident & Trauma Care Centre", "trauma"),
    (r"^Criticare Lifeline", "Criticare Lifeline Hospital, Kamothe", "mid_private"),
    (r"^Kamothe Criticare", "Kamothe Criticare Hospital", "mid_private"),
    (r"^Galaxy Criticare", "Galaxy Criticare Hospital", "mid_private"),
    (r"^Dr\. Alat", "Dr. Alat's Sushrut Multispeciality Hospital", "mid_private"),
    (r"^Healing Hands", "Healing Hands Clinic, Vashi", "mid_private"),
    (r"^Dr\. Parikhs", "Dr. Parikh's Nursing Home and ICCU, Vashi", "mid_private"),
    (r"^Sanjeevani Chandrabhan", "Sanjeevani Chandrabhan Agrawal Charitable Trust Hospital", "mid_private"),
]

osm = load("osm-hospitals-mumbai.json")["elements"]
candidates = []
for el in osm:
    tags = el.get("tags", {})
    nm = tags.get("name")
    if not nm:
        continue
    lat = el.get("lat") or (el.get("center") or {}).get("lat")
    lon = el.get("lon") or (el.get("center") or {}).get("lon")
    if lat is None or lon is None:
        continue
    candidates.append({"name": nm, "lat": float(lat), "lon": float(lon),
                       "osm": f"{el['type'][0]}{el['id']}",
                       "emergency": tags.get("emergency"),
                       "operator": tags.get("operator")})

# Match, then dedupe by (display name) and by proximity (<250 m) to avoid
# the same campus appearing twice from node+way duplicates.
def metres(a, b):
    dlat = (a[0] - b[0]) * 111_320
    dlon = (a[1] - b[1]) * 111_320 * math.cos(math.radians((a[0] + b[0]) / 2))
    return math.hypot(dlat, dlon)

hospitals, used_names, used_pts = [], set(), []
for pat, display, tier in PICKS:
    best = None
    for c in candidates:
        if re.search(pat, c["name"], re.I):
            if best is None or (c["emergency"] == "yes" and best["emergency"] != "yes"):
                best = c
    if not best:
        continue
    if display in used_names:
        continue
    pt = (best["lat"], best["lon"])
    if any(metres(pt, u) < 250 for u in used_pts):
        continue
    used_names.add(display)
    used_pts.append(pt)
    hospitals.append({"name": display, "lat": best["lat"], "lon": best["lon"],
                      "osm": best["osm"], "tier": tier,
                      "emergency_tag": best["emergency"]})

# ---------------------------------------------------------------- emit SQL
out = []
w = out.append
w("-- AUTO-GENERATED by scripts/gen_seed.py. Do not edit by hand.")
w("-- Real geography: OpenStreetMap contributors, ODbL 1.0. Retrieved " + RETRIEVED + ".")
w("-- Simulated capacity values are marked provenance='simulated'.")
w("set search_path = public, extensions;")
w("")

w("-- ============================ WARDS (REAL) ============================")
for wd in wards:
    gj = json.dumps(wd["geojson"], separators=(",", ":"))
    w(f"""insert into public.wards (code, name, zone, boundary, centroid, provenance, source_name, source_ref, retrieved_at)
values ({q(wd['code'])}, {q(wd['name'])}, {q(wd['zone'])},
  st_geomfromgeojson({q(gj)})::geography,
  st_centroid(st_geomfromgeojson({q(gj)}))::geography,
  'real', 'OpenStreetMap / Nominatim', {q(wd['osm'])}, {q(RETRIEVED)})
on conflict (code) do update set name = excluded.name, zone = excluded.zone,
  boundary = excluded.boundary, centroid = excluded.centroid, retrieved_at = excluded.retrieved_at;""")
w("")

w("-- ========================= LOCALITIES (REAL) =========================")
for lo in localities:
    w(f"""insert into public.localities (name, place_type, location, provenance, source_ref)
values ({q(lo['name'])}, {q(lo['type'])}, st_setsrid(st_makepoint({lo['lon']:.6f}, {lo['lat']:.6f}), 4326)::geography, 'real', {q(lo['osm'])});""")
w("")

w("-- ======================= ROAD CORRIDORS (REAL) =======================")
for key, (label, lines) in corridors.items():
    multi = "MULTILINESTRING(" + ",".join("(" + ln[len("LINESTRING("):] for ln in lines) + ")"
    w(f"""insert into public.road_corridors (key, name, geom, length_km, provenance, source_name, retrieved_at)
values ({q(key)}, {q(label)}, st_geomfromtext({q(multi)}, 4326)::geography,
  round((st_length(st_geomfromtext({q(multi)}, 4326)::geography) / 1000.0)::numeric, 1),
  'real', 'OpenStreetMap', {q(RETRIEVED)})
on conflict (key) do update set name = excluded.name, geom = excluded.geom,
  length_km = excluded.length_km, retrieved_at = excluded.retrieved_at;""")
w("")

w("-- ====================== HOSPITALS (REAL LOCATIONS) ===================")
for h in hospitals:
    ward = None
    # assign ward by point-in-polygon in SQL later; keep null here
    w(f"""insert into public.hospitals (name, short_name, address, locality, location, location_provenance,
  hospital_type, hospital_type_provenance, source_name, source_ref, source_retrieved_at,
  receiving_status, receiving_status_provenance, receiving_status_updated_at,
  data_feed_type, sim_feed_state, verification_status, freshness_threshold_minutes)
values ({q(h['name'])}, {q(h['name'])}, {q(h['name'] + ', Mumbai')}, null,
  st_setsrid(st_makepoint({h['lon']:.6f}, {h['lat']:.6f}), 4326)::geography, 'real',
  {q(h['tier'] if h['tier'] in ('municipal', 'state_government', 'central_government', 'private', 'trust') else 'private')}::public.hospital_type,
  'manual', 'OpenStreetMap', {q(h['osm'])}, {q(RETRIEVED)},
  'unknown', 'unknown', null, 'simulated', 'online', 'unverified', 30)
on conflict do nothing;""")
w("")

# Ward assignment by containment (real geometry).
w("-- Assign each hospital to the BMC ward that contains it (REAL geometry).")
w("""update public.hospitals h set ward_code = w.code
from public.wards w
where h.ward_code is null
  and st_contains(w.boundary::geometry, h.location::geometry);""")
w("")
w("-- Fill locality from the nearest named locality within 2 km (REAL data).")
w("""update public.hospitals h set locality = l.name
from lateral (
  select name from public.localities
  where st_dwithin(location, h.location, 2000)
  order by location <-> h.location limit 1
) l
where h.locality is null;""")
w("")

header = out[:4]
ward_sql, loc_sql, cor_sql, hosp_sql = [], [], [], []
mode = None
for line in out[4:]:
    if line.startswith("-- ============================ WARDS"):
        mode = ward_sql
    elif line.startswith("-- ========================= LOCALITIES"):
        mode = loc_sql
    elif line.startswith("-- ======================= ROAD CORRIDORS"):
        mode = cor_sql
    elif line.startswith("-- ====================== HOSPITALS"):
        mode = hosp_sql
    if mode is not None:
        mode.append(line)

def write(name, body):
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write("\n".join(header + body))
    print(name, len("\n".join(header + body)), "bytes")

write("01a_wards.sql", ward_sql)
write("01b_localities.sql", loc_sql)
write("01c_corridors.sql", cor_sql)
write("01d_hospitals.sql", hosp_sql)
print(f"wards={len(wards)} localities={len(localities)} corridors={len(corridors)} hospitals={len(hospitals)}")
