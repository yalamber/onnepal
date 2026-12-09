#!/usr/bin/env bash
# Builds everything the /map page needs. Re-run about once a quarter.
#
#   1. map-build/nepal-basemap-YYYYMMDD.pmtiles   Protomaps daily build, cut to Nepal (OSM, ODbL)
#   2. map-build/nepal-overlays-YYYYMMDD.pmtiles  boundaries, treks, peaks, health facilities
#   3. public/map-assets/{fonts,sprites,places.json}  committed; served as static assets
#
# Needs: brew install pmtiles tippecanoe. Then upload the two .pmtiles files
# to R2 with the commands this prints, and update src/lib/map/manifest.ts.
set -euo pipefail
cd "$(dirname "$0")/../.."

BUILD=map-build
ASSETS=public/map-assets
MAXZOOM="${MAXZOOM:-14}"   # 14 keeps the basemap under R2's single-upload limit; MapLibre overzooms
mkdir -p "$BUILD" "$ASSETS"

echo "== overlays + search index (boundaries, OpenStreetMap)"
if [ "${SKIP_FETCH:-0}" != "1" ]; then npx --yes tsx scripts/map/fetch-overlays.ts; fi

echo "== basemap"
KEY=$(curl -fsS https://build-metadata.protomaps.dev/builds.json | python3 -c "import json,sys; print(json.load(sys.stdin)[-1]['key'])")
DATE="${KEY%.pmtiles}"
BASEMAP="nepal-basemap-$DATE"
if [ ! -f "$BUILD/$BASEMAP.pmtiles" ]; then
  pmtiles extract "https://build.protomaps.com/$KEY" "$BUILD/$BASEMAP.pmtiles" \
    --region="$BUILD/region.geojson" --maxzoom="$MAXZOOM" --download-threads=8
fi

echo "== overlay tiles"
# Stamped with the run time, not the basemap date: tiles are cached as
# immutable under this name, so two builds must never share one.
OVERLAYS="nepal-overlays-$(date -u +%Y%m%d-%H%M)"
T="$BUILD/tmp"; rm -rf "$T"; mkdir -p "$T"
COMMON=(--force --quiet --no-tile-compression)
# Boundaries: shared borders must stay aligned between neighbours.
tippecanoe "${COMMON[@]}" -o "$T/admin.mbtiles" -Z3 -z12 \
  --no-simplification-of-shared-nodes --coalesce-densest-as-needed --no-tiny-polygon-reduction \
  -L provinces:"$BUILD/provinces.geojson" -L districts:"$BUILD/districts.geojson" -L outline:"$BUILD/outline.geojson"
tippecanoe "${COMMON[@]}" -o "$T/local.mbtiles" -Z6 -z12 \
  --no-simplification-of-shared-nodes --coalesce-densest-as-needed --no-tiny-polygon-reduction \
  -L locallevels:"$BUILD/locallevels.geojson" -L protected:"$BUILD/protected.geojson"
# Every layer stops at z12: one source has one maxzoom, and MapLibre overzooms past it.
# Points: keep every feature (the style decides what shows at each zoom).
tippecanoe "${COMMON[@]}" -o "$T/labels.mbtiles" -Z3 -z12 -r1 --no-feature-limit --no-tile-size-limit \
  -L labels:"$BUILD/labels.geojson"
tippecanoe "${COMMON[@]}" -o "$T/treks.mbtiles" -Z5 -z12 --no-feature-limit --no-tile-size-limit \
  -L treks:"$BUILD/treks.geojson"
tippecanoe "${COMMON[@]}" -o "$T/peaks.mbtiles" -Z6 -z12 -r1 --no-feature-limit --no-tile-size-limit \
  -L peaks:"$BUILD/peaks.geojson"
tippecanoe "${COMMON[@]}" -o "$T/health.mbtiles" -Z7 -z12 -r1 --no-feature-limit --no-tile-size-limit \
  -L health:"$BUILD/health.geojson"
tile-join --force --quiet --no-tile-size-limit -o "$BUILD/$OVERLAYS.pmtiles" \
  "$T/admin.mbtiles" "$T/local.mbtiles" "$T/labels.mbtiles" "$T/treks.mbtiles" "$T/peaks.mbtiles" "$T/health.mbtiles"
rm -rf "$T"

echo "== fonts and sprites (protomaps/basemaps-assets: OFL fonts, CC0 sprites)"
if [ ! -d "$ASSETS/fonts/Noto Sans Regular" ]; then
  TMP=$(mktemp -d)
  curl -fsSL https://github.com/protomaps/basemaps-assets/archive/refs/heads/main.tar.gz | tar -xz -C "$TMP"
  SRC="$TMP/basemaps-assets-main"
  mkdir -p "$ASSETS/fonts" "$ASSETS/sprites/v4"
  for f in "Noto Sans Regular" "Noto Sans Medium" "Noto Sans Italic" "Noto Sans Devanagari Regular v1"; do
    cp -R "$SRC/fonts/$f" "$ASSETS/fonts/"
  done
  cp "$SRC/fonts/OFL.txt" "$ASSETS/fonts/"
  cp "$SRC"/sprites/v4/light* "$ASSETS/sprites/v4/"
  rm -rf "$TMP"
fi

echo "== test fixture"
if [ ! -f tests/fixtures/tiny.pmtiles ]; then
  mkdir -p tests/fixtures
  printf '%s\n' \
    '{"type":"Feature","properties":{"name":"Kathmandu"},"geometry":{"type":"Point","coordinates":[85.324,27.7172]}}' \
    '{"type":"Feature","properties":{"name":"Pokhara"},"geometry":{"type":"Point","coordinates":[83.9856,28.2096]}}' \
    > "$BUILD/tiny.geojson"
  tippecanoe --force --quiet -o tests/fixtures/tiny.pmtiles -Z0 -z2 -r1 -l places "$BUILD/tiny.geojson"
fi

ls -lh "$BUILD"/*.pmtiles
cat <<MSG

Done. Next:

1) Upload to R2 (production):
   npx wrangler r2 object put onnepal-images/tiles/$BASEMAP.pmtiles --file=$BUILD/$BASEMAP.pmtiles --remote
   npx wrangler r2 object put onnepal-images/tiles/$OVERLAYS.pmtiles --file=$BUILD/$OVERLAYS.pmtiles --remote

   For local dev, the same two commands with --local instead of --remote.

2) Point the app at them in src/lib/map/manifest.ts:
   basemap: '$BASEMAP', overlays: '$OVERLAYS', built: '$DATE'

3) Commit public/map-assets/ (fonts, sprites, places.json) and the manifest.
MSG
