#!/bin/bash
set -euo pipefail

MIRROR_URL="${MIRROR_URL:-https://mirror.komelt.dev}"
output=./out/data.mbtiles
osm=./tmp/data.osm.pbf
portals=./tmp/cestni-portali.geojson
bridges=./tmp/cestni-mostovi.geojson

coastline=./tmp/coastline.geojson
rail_stations=./tmp/zelezniske-postaje.geojson
rail_construction=./tmp/zelezniske-proge-v-gradnji.geojson
rail_electrification=./tmp/elektrificirane-proge.geojson
runways=./tmp/letaliske-steze.geojson

prepare_overlays() (
  local overlay refresh=false
  for overlay in "$portals" "$bridges" "$coastline" "$rail_stations" "$rail_construction" "$rail_electrification" "$runways"; do
    if [[ ! -s "$overlay" || "$osm" -nt "$overlay" || ./out/tunnel-portals.py -nt "$overlay" || ./out/rail_stations.py -nt "$overlay" ]]; then
      refresh=true
      break
    fi
  done
  if [[ "$refresh" == false && ! ./out/bridge_marks.py -nt "$bridges" && ! ./out/coastline.py -nt "$coastline"
        && ! ./out/rail_construction.py -nt "$rail_construction"
        && ! ./out/rail_electrification.py -nt "$rail_electrification"
        && ! ./out/runways.py -nt "$runways" ]]; then
    exit 0
  fi
  local staging
  staging=$(mktemp -d ./tmp/opendtk-sloji.XXXXXX)
  trap 'rm -rf -- "$staging"' EXIT
  python3 ./out/tunnel-portals.py "$osm" "$staging/portals.geojson" \
    --rail-stations "$staging/zelezniske-postaje.geojson" \
    --rail-construction "$staging/zelezniske-proge-v-gradnji.geojson" \
    --rail-electrification "$staging/elektrificirane-proge.geojson" \
    --runways "$staging/letaliske-steze.geojson" \
    --bridge-marks "$staging/bridges.geojson" --coastline "$staging/coastline.geojson"
  chmod 644 "$staging/"*.geojson
  mv "$staging/portals.geojson" "$portals"
  mv "$staging/bridges.geojson" "$bridges"
  mv "$staging/coastline.geojson" "$coastline"
  mv "$staging/zelezniske-postaje.geojson" "$rail_stations"
  mv "$staging/zelezniske-proge-v-gradnji.geojson" "$rail_construction"
  mv "$staging/elektrificirane-proge.geojson" "$rail_electrification"
  mv "$staging/letaliske-steze.geojson" "$runways"
)
contour=DTM_SLO_RELIEF_EL_PLASTNICE_EPSG4326_line

# Relief points are independent of OSM and the existing contour/MBTiles archive.
dtm_trig=./tmp/trigonometri-dtm.geojson
visinske_args=()
if [[ -f "$dtm_trig" ]]; then
  visinske_args=(--dtm "$dtm_trig")
fi
python3 ./out/visinske_tocke.py ./tmp/visinske-tocke.geojson "${visinske_args[@]}"

if [[ -f "$output" ]]; then
  echo "File $output already exists"
  if [[ -s "$osm" ]]; then
    prepare_overlays
  elif [[ ! -s "$portals" || ! -s "$bridges" || ! -s "$coastline" || ! -s "$rail_stations" || ! -s "$rail_construction" || ! -s "$rail_electrification" || ! -s "$runways" ]]; then
    echo "Missing $osm; OSM overlays cannot be prepared from this MBTiles alone." >&2
  fi
  exit 0
fi

# An existing OpenDTK MBTiles (or a contour-only archive) is a static contour
# source. Paths set in CONTOUR_MBTILES must be visible inside this container.
contour_mbtiles="${CONTOUR_MBTILES:-}"
if [[ -z "$contour_mbtiles" && ( -e ./tmp/contours.mbtiles || -L ./tmp/contours.mbtiles ) ]]; then
  contour_mbtiles=./tmp/contours.mbtiles
fi
if [[ -n "$contour_mbtiles" && ( ! -f "$contour_mbtiles" || ! -r "$contour_mbtiles" ) ]]; then
  echo "Cannot read CONTOUR_MBTILES: $contour_mbtiles" >&2
  exit 1
fi

mkdir -p ./tmp ./out/tmp
if [[ ! -s "$osm" ]]; then
  wget -O "$osm.part" "${MIRROR_URL}/osm/europe/slovenia-latest.osm.pbf"
  mv "$osm.part" "$osm"
fi
prepare_overlays

stage=$(mktemp -d ./out/tmp/tiles-build.XXXXXX)
trap 'rm -rf -- "$stage"' EXIT
config=./out/config.json
if [[ -n "$contour_mbtiles" ]]; then
  echo "Reusing existing contour tiles from $contour_mbtiles"
  python3 - "$config" "$stage/osm-config.json" <<'PY'
import json
import sys

with open(sys.argv[1]) as source:
    config = json.load(source)
config['layers'].pop('contour')
with open(sys.argv[2], 'w') as destination:
    json.dump(config, destination)
PY
  config="$stage/osm-config.json"
elif [[ ! -f "./tmp/$contour.shp" ]]; then
  echo "No existing contour tiles supplied; preparing the GURS source for first-time setup."
  if [[ ! -s "./tmp/$contour.zip" ]]; then
    wget -O "./tmp/$contour.zip.part" "${MIRROR_URL}/gurs/$contour.zip"
    mv "./tmp/$contour.zip.part" "./tmp/$contour.zip"
  fi
  unzip -o "./tmp/$contour.zip" -d ./tmp
fi

mkdir "$stage/store"
/usr/src/app/tilemaker --input "$osm" \
  --output "$stage/osm.mbtiles" \
  --config "$config" \
  --process ./out/process.lua \
  --store "$stage/store"

if [[ -n "$contour_mbtiles" ]]; then
  python3 ./out/reuse-contours.py "$contour_mbtiles" "$stage/osm.mbtiles" "$stage/data.mbtiles"
  mv "$stage/data.mbtiles" "$output"
else
  mv "$stage/osm.mbtiles" "$output"
fi
