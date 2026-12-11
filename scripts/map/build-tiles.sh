#!/usr/bin/env bash
# Builds everything the /map page needs. Re-run about once a quarter.
#
#   1. map-build/nepal-basemap-YYYYMMDD.pmtiles   Protomaps daily build, cut to Nepal (OSM, ODbL)
#   2. map-build/nepal-overlays-YYYYMMDD.pmtiles  boundaries, treks, peaks, health facilities
#   3. map-build/nepal-essentials-YYYYMMDD.pmtiles  petrol pumps, banks and ATMs, pharmacies, police, bus parks, airports
#   4. public/map-assets/{fonts,sprites,places.json,nearby/}  committed; served as static assets
#
# Needs: brew install pmtiles tippecanoe. Then upload the .pmtiles files
# to R2 with the commands this prints, and update src/lib/map/manifest.ts.
#
# After fetch-overlays.ts changes the trek data, also rebuild the trek pages' data
# (committed files, no upload):  npx --yes tsx scripts/map/build-treks.ts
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
  SRC="https://build.protomaps.com/$KEY"
  # Two cuts, merged into one archive:
  #   - a wide box at low zoom (0-7), so the surroundings are complete when the
  #     whole country is in view (otherwise missing tiles show as blank squares);
  #   - Nepal plus a ~25 km margin at zoom 8 and up, where the bulk of the data is.
  # The zoom ranges don't overlap, so tile-join never has to merge two tiles.
  pmtiles extract "$SRC" "$BUILD/wide-z0-7.pmtiles" --bbox=72,17,96,39 --maxzoom=7
  pmtiles extract "$SRC" "$BUILD/region-z8-$MAXZOOM.pmtiles" \
    --region="$BUILD/region.geojson" --minzoom=8 --maxzoom="$MAXZOOM" --download-threads=8
  tile-join --force --quiet --no-tile-size-limit -o "$BUILD/$BASEMAP.pmtiles" \
    "$BUILD/wide-z0-7.pmtiles" "$BUILD/region-z8-$MAXZOOM.pmtiles"
  rm -f "$BUILD/wide-z0-7.pmtiles" "$BUILD/region-z8-$MAXZOOM.pmtiles"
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

# Essentials (petrol pumps, banks, pharmacies…) are an archive of their own: 11,000+ points
# would more than double the weight of a town's tiles, and the map only reads this one
# while one of those layers is switched on.
ESSENTIALS="nepal-essentials-$(date -u +%Y%m%d-%H%M)"
tippecanoe "${COMMON[@]}" -o "$T/essentials.mbtiles" -Z7 -z12 -r1 --no-feature-limit --no-tile-size-limit \
  -L essentials:"$BUILD/essentials.geojson"
tile-join --force --quiet --no-tile-size-limit -o "$BUILD/$ESSENTIALS.pmtiles" "$T/essentials.mbtiles"
rm -rf "$T"

echo "== the \"nearest\" index (hospitals and essentials by half-degree square)"
npx --yes tsx scripts/map/build-nearby.ts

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
   npx wrangler r2 object put onnepal-images/tiles/$BASEMAP.pmtiles --file=$BUILD/$BASEMAP.pmtiles --cache-control "public, max-age=31536000, immutable" --remote
   npx wrangler r2 object put onnepal-images/tiles/$OVERLAYS.pmtiles --file=$BUILD/$OVERLAYS.pmtiles --cache-control "public, max-age=31536000, immutable" --remote
   npx wrangler r2 object put onnepal-images/tiles/$ESSENTIALS.pmtiles --file=$BUILD/$ESSENTIALS.pmtiles --cache-control "public, max-age=31536000, immutable" --remote
   (the large upload sometimes fails with a 502: run it again)

   For local dev, the same commands with --local instead of --remote.

2) Point the app at them in src/lib/map/manifest.ts:
   basemap: '$BASEMAP', overlays: '$OVERLAYS', essentials: '$ESSENTIALS', built: '$DATE'

3) Commit public/map-assets/ (fonts, sprites, places.json, nearby/) and the manifest.
MSG
