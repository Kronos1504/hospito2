#!/usr/bin/env python3
"""Builds convex/seed/reference.json from the generated SQL seed files."""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
SEED = os.path.join(HERE, "..", "supabase", "seed")
OUT = os.path.join(HERE, "..", "convex", "seed", "reference.json")

S = r"'((?:[^']|'')*)'"


def unq(v):
    if v is None:
        return None
    return v.replace("''", "'")


def read(name):
    with open(os.path.join(SEED, name), encoding="utf-8") as f:
        return f.read().splitlines()


wards = []
for line in read("01a_wards.sql"):
    m = re.match(r"\(" + S + "," + S + "," + S + r",'(\{.*\})'," + S + r"\)", line)
    if not m:
        continue
    code, name, zone, gj, osm = m.groups()
    geo = json.loads(gj)
    pts = [p for poly in geo["coordinates"] for ring in poly for p in ring]
    lon = sum(p[0] for p in pts) / len(pts)
    lat = sum(p[1] for p in pts) / len(pts)
    wards.append({
        "code": unq(code),
        "name": unq(name),
        "zone": unq(zone),
        "boundary": geo["coordinates"],
        "centroidLat": round(lat, 6),
        "centroidLon": round(lon, 6),
        "sourceName": "OpenStreetMap / Nominatim",
        "sourceRef": unq(osm),
        "retrievedAt": 1765446900000,
    })

localities = []
for line in read("01b_localities.sql"):
    m = re.match(r"\(" + S + "," + S + r",([0-9.]+),([0-9.]+)," + S + r"\)", line)
    if not m:
        continue
    name, ptype, lon, lat, osm = m.groups()
    localities.append({
        "name": unq(name),
        "placeType": unq(ptype),
        "lon": float(lon),
        "lat": float(lat),
        "sourceRef": unq(osm),
    })

corridors = []
for line in read("01c_corridors.sql"):
    m = re.match(r"\(" + S + "," + S + r",'(MULTILINESTRING\(.*\))'\)", line)
    if not m:
        continue
    key, name, wkt = m.groups()
    body = wkt[len("MULTILINESTRING("):-1]
    lines = []
    for part in body.split("),("):
        pts = []
        for pair in part.strip("()").split(","):
            x, y = pair.split()
            pts.append([float(x), float(y)])
        lines.append(pts)
    corridors.append({
        "key": unq(key),
        "name": unq(name),
        "geometry": lines,
        "sourceName": "OpenStreetMap",
        "retrievedAt": 1765446900000,
    })

hospitals = []
for line in read("01d_hospitals.sql"):
    m = re.match(r"\(" + S + "," + S + r",'([0-9.]+)','([0-9.]+)'," + S + "," + S + r"\)", line)
    if not m:
        continue
    name, address, lon, lat, htype, osm = m.groups()
    hospitals.append({
        "name": unq(name),
        "shortName": unq(name),
        "address": unq(address),
        "lon": float(lon),
        "lat": float(lat),
        "hospitalType": unq(htype),
        "sourceRef": unq(osm),
    })

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(
        {"wards": wards, "localities": localities, "corridors": corridors, "hospitals": hospitals},
        f,
        separators=(",", ":"),
    )
print(
    f"wards={len(wards)} localities={len(localities)} "
    f"corridors={len(corridors)} hospitals={len(hospitals)} "
    f"bytes={os.path.getsize(OUT)}"
)
