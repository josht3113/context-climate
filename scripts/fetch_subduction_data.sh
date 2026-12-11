#!/usr/bin/env bash
# One-off raw data pull for public/subduction-explorer.html.
# USGS ComCat M>=5.0, 2000-01-01 to 2025-12-31, per zone, plus Smithsonian GVP Holocene volcanoes.
set -u
OUT=data/subduction-raw
mkdir -p "$OUT"
Q='https://earthquake.usgs.gov/fdsnws/event/1/query?format=csv&starttime=2000-01-01&endtime=2026-01-01&minmagnitude=5&orderby=time-asc&eventtype=earthquake'
fetch(){ # name minlat maxlat minlon maxlon
  for i in 1 2 3; do
    curl -sfL --max-time 300 "$Q&minlatitude=$2&maxlatitude=$3&minlongitude=$4&maxlongitude=$5" -o "$OUT/q_$1.csv" && break
    sleep 20
  done
  echo "$1: $(($(wc -l < "$OUT/q_$1.csv")-1)) events"
}
fetch tonga    -40 -10  170  195
fetch chile    -45 -15  -82  -58
fetch japan     28  48  126  152
fetch aleutian  48  66  160  220
fetch cascadia  38  52 -132 -116
fetch marianas   8  26  138  152
fetch sunda    -14   8   92  125
fetch peru     -20   0  -84  -66
# Smithsonian GVP Holocene volcano list (WFS), NOAA NCEI volcano locations as a fallback
curl -sfL --max-time 300 'https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=GVP-VOTW:Smithsonian_VOTW_Holocene_Volcanoes&outputFormat=csv' -o "$OUT/gvp_holocene.csv" \
  && echo "gvp: $(wc -l < "$OUT/gvp_holocene.csv") lines" || { echo "gvp WFS failed"; rm -f "$OUT/gvp_holocene.csv"; }
for p in 1 2 3 4 5 6 7 8; do
  curl -sfL --max-time 120 "https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/volcanolocs?page=$p&itemsPerPage=500" -o "$OUT/ncei_volc_p$p.json" || rm -f "$OUT/ncei_volc_p$p.json"
done
ls -la "$OUT"
