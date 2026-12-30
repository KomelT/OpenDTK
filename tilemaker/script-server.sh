#!/bin/bash

if [ -z "$TILEMAKER_SERVER_URL" ]; then
  TILEMAKER_SERVER_URL="http://localhost/tileserver"
fi

sed -i "s|http://localhost/tileserver|${TILEMAKER_SERVER_URL}|g" ./static/spec.json

sed -i "s|http://localhost/tileserver|${TILEMAKER_SERVER_URL}|g" ./static/style.json

# Publish independently prepared OSM and GURS overlays without rebuilding tiles.
for overlay in cestni-portali.geojson cestni-mostovi.geojson coastline.geojson zelezniske-postaje.geojson \
    zelezniske-proge-v-gradnji.geojson elektrificirane-proge.geojson letaliske-steze.geojson visinske-tocke.geojson; do
  if [ -r "./out/tmp/$overlay" ]; then
    cp "./out/tmp/$overlay" "./static/$overlay" || exit 1
  else
    printf '%s\n' '{"type":"FeatureCollection","features":[]}' > "./static/$overlay" || exit 1
  fi
done

# Run tilemaker
/usr/src/app/tilemaker-server --input ./out/data.mbtiles --static /var/app/static
