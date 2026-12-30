# OpenDTK

## Description

Open implementation of Slovenian map DTK 25 (Državna Topografska Karta 1:25000), with data from OpenStreetMap.

## Development preview

Copy `.env.sample` to `.env.dev` if it does not exist, then run `docker compose up -d --build` and open <http://localhost/>. The first run generates vector tiles if `tilemaker/data.mbtiles` is missing. In the split view (`↔️`), **Original DTK 25 (GURS)** is shown on the right by default, both locally and in production. Choose **Pregled vektorskih tajlov** to inspect raw tile attributes. Hover over the OpenDTK map to identify a visible feature.

The right-hand raster is for visual comparison only. Vite (development) and Nginx (production) proxy the same `/dtk25-reference/` PNG requests to the existing GURS raster mirror at `gis.komelt.dev`; no raster files are bundled or regenerated.

See the [style notes and reference views](style/openDtkStyle.md) and [repository instructions](AGENTS.md). Style-only changes do not require new vector tiles.

For an intentional OSM rebuild, keep the old archive as `tilemaker/tmp/contours.mbtiles` (or set `CONTOUR_MBTILES` in `.env.dev` to a readable path inside the build container). With `tilemaker/data.mbtiles` moved out of the way, the generator builds OSM tiles and reuses the saved contour layer without opening the shapefile.

Road tunnel portals, bridge marks, coastline, railway stations, railway construction, electrification and runway outlines are separate OSM-derived overlays. To refresh them from the same cached OSM extract used for `data.mbtiles` without rebuilding the archive, run `docker compose run --build --rm --no-deps tilemaker` followed by `docker compose up -d --build --no-deps --force-recreate tileserver`. This publishes the refreshed overlays with the current server script. With only an MBTiles archive and no matching OSM extract, the server can still display the base map, but cannot create missing marks. If MBTiles is missing, Tilemaker performs a normal build.

### Elevation points

The standalone `visinske-tocke.geojson` publishes the [reviewed DTK 25 spot heights, GURS passes/saddles, and trigonometric points](style/visinske-tocke.md). The checked-in selection covers pilot sites in Bohinj and Koper; peak names and heights already come from existing OSM tiles. The separate optional nationwide DTM layer can be prepared from the official `EL_VISINSKETOCKE_T` export:

```sh
ogr2ogr -f GeoJSON -lco RFC7946=YES -t_srs EPSG:4326 -dim XY -where 'VRSTA_TOC IN (4, 7)' \
  tilemaker/tmp/trigonometri-dtm.geojson /path/to/EL_VISINSKETOCKE_T.shp
```

If the current export is unavailable, the pinned GURS archive is usable instead. The importer requires GDAL (`gdaltransform`), verifies the file hash and never executes the serialized objects:

```sh
mkdir -p tilemaker/tmp
curl -fL 'https://zenodo.org/api/records/11192340/files/heightpoints.gz/content' \
  -o tilemaker/tmp/heightpoints.gz
python3 tilemaker/archive_dtm_trig.py tilemaker/tmp/heightpoints.gz tilemaker/tmp/trigonometri-dtm.geojson
```

With either input, publish without rebuilding OSM tiles or contours:

```sh
python3 tilemaker/visinske_tocke.py tilemaker/tmp/visinske-tocke.geojson --dtm tilemaker/tmp/trigonometri-dtm.geojson
docker compose up -d --build --no-deps --force-recreate tileserver
```

Omit `--dtm …` to publish the reviewed pilot only. Normal Tilemaker startup also publishes the elevation overlay, using `trigonometri-dtm.geojson` when present, even when `data.mbtiles` already exists.

## Production updates

For app, style, or Nginx changes, run from the OpenDTK checkout on Prod:

```sh
git pull --ff-only
docker compose -f docker-compose.prod.yaml run --rm --build --no-deps app
docker compose -f docker-compose.prod.yaml up -d --no-deps --force-recreate nginx
```

Keep `.env.prod` and `tilemaker/data.mbtiles` in place. The two tile-server URLs in `.env.prod` should use `https://opendtk.komelt.dev/tileserver`. The commands above do not run Tilemaker or regenerate contours. Only when the tileserver configuration or image changes, also recreate `tileserver` with `--build --no-deps --force-recreate`, then recreate Nginx so it resolves the new container address.
