#!/usr/bin/env bash
# Fetches REAL public reference data from OpenStreetMap (ODbL) for the Mumbai demo:
#   - BMC ward boundary polygons (via Nominatim polygon_geojson)
#   - Named arterial corridors (WEH, EEH, LBS Marg, JVLR, Sion-Panvel, SCLR, Andheri-Kurla Rd) via Overpass
# Usage policy: Nominatim max 1 req/s with identifying User-Agent; Overpass public instances are shared.
set -u
cd "$(dirname "$0")/../data/raw"
UA="GoldenHour-Mumbai-Prototype/0.1 (educational emergency-response prototype)"
mkdir -p wards
for w in "A" "B" "C" "D" "E" "F/N" "F/S" "G/N" "G/S" "H/E" "H/W" "K/E" "K/W" "L" "M/E" "M/W" "N" "P/N" "P/S" "R/C" "R/N" "R/S" "S" "T"; do
  safe=$(echo "$w" | tr '/' '_')
  if [ -s "wards/$safe.json" ] && grep -q '"geojson"' "wards/$safe.json"; then continue; fi
  curl -s -m 30 -G "https://nominatim.openstreetmap.org/search" \
    --data-urlencode "q=$w Ward, Mumbai" --data-urlencode "format=jsonv2" \
    --data-urlencode "polygon_geojson=1" --data-urlencode "polygon_threshold=0.0003" \
    --data-urlencode "limit=3" -H "User-Agent: $UA" -o "wards/$safe.json"
  echo "ward $w -> $(wc -c < wards/$safe.json) bytes"
  sleep 1.3
done

MIRRORS=("https://overpass.kumi.systems/api/interpreter" "https://overpass.private.coffee/api/interpreter" "https://maps.mail.ru/osm/tools/overpass/api/interpreter" "https://overpass-api.de/api/interpreter")
CORRIDOR_Q='[out:json][timeout:120];(way["highway"~"^(motorway|trunk|primary|motorway_link|trunk_link)$"]["name"~"Western Express Highway|Eastern Express Highway|Lal Bahadur Shastri|LBS Marg|Jogeshwari.?Vikhroli Link|Sion.?Panvel|Santacruz.?Chembur Link|Andheri.?Kurla",i](18.88,72.75,19.30,73.12););out geom tags;'
for attempt in 1 2 3; do
  for m in "${MIRRORS[@]}"; do
    curl -s -m 150 -X POST "$m" -H "User-Agent: $UA" --data-urlencode "data=$CORRIDOR_Q" -o osm-corridors.json
    if grep -q '"elements"' osm-corridors.json && [ "$(wc -c < osm-corridors.json)" -gt 5000 ]; then
      echo "corridors OK from $m: $(wc -c < osm-corridors.json) bytes"; exit 0
    fi
    echo "corridors failed on $m (attempt $attempt)"; sleep $((attempt * 5))
  done
done
echo "corridor fetch failed on all mirrors"
