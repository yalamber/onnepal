# Nepal Map (`/map`) — design

Date: 2026-12-09 · Status: for approval (builder check done)

## Intent

Give OnNepal an open-source interactive map in the spirit of
[nakarte.me](https://nakarte.me) ([MIT source](https://github.com/wladich/nakarte)):
switchable base maps, outdoor tools (measure, draw, GPX, elevation profile),
**with Nepal-specific data loaded on it**: boundaries down to the 753 local
levels, trekking routes, peaks, health facilities, and the portal's own live
datasets (earthquakes, fire hotspots, city AQI/weather). It extends the open
data portal: the datasets we already publish as pages and JSON become layers
people can see in place.

The user chose this approach (self-hosted vector map on MapLibre) over hosting
a nakarte fork or a Leaflet build on public tile servers.

## Goals

- `/map`: a full-screen map that loads fast, works on phones, and costs
  nothing per view (no API keys, no paid tile services).
- Base maps: **Streets**, **Terrain** (hillshade + contour lines), **Satellite
  (today)**: NASA's daily true-colour imagery, plus a **3D terrain** toggle.
- Nepal overlays, each toggleable, with click-for-details:
  - Admin boundaries: provinces (7), districts (77), local levels (753)
  - Protected areas (national parks, reserves)
  - Trekking routes (OSM `route=hiking`, ~124 named, e.g. Annapurna Circuit,
    Langtang, Manaslu, Great Himalaya Trail)
  - Peaks with elevation (~3,150)
  - Hospitals & clinics (~3,900)
  - Live: earthquakes (90 days, sized by magnitude), fire hotspots (7 days),
    city AQI and current weather (17 cities)
- Tools (ported ideas from nakarte, not its code):
  1. **Measure** distance (and area when the shape is closed)
  2. **Draw a route** (editable polyline) with an **elevation profile**: total
     ascent/descent, min/max elevation, distance
  3. **Import** GPX / KML / GeoJSON (file picker + drag-and-drop) → shown as
     tracks with their own profile; **export** drawn/imported tracks as GPX,
     KML, GeoJSON
  4. **Coordinates & "what's here"**: lat/lon (decimal + DMS) and UTM
     (zones 44N/45N), elevation at the point, which local level / district /
     province it falls in, nearest town; copy to clipboard
  5. **Locate me** (browser geolocation)
  6. **Search**: places from our own data (local levels, districts, cities,
     peaks, trek names), no third-party geocoder
  7. **Shareable link**: the URL hash carries view, base map, overlays and
     drawn tracks, so a link reproduces the map
- Every source attributed on the map and its license respected.

## Non-goals (this stage)

- Turn-by-turn routing / navigation, offline mode, a mobile app
- Server-side saved maps or user accounts; print/PDF export; saved sessions
  (nakarte has these: candidates for a later stage)
- Editing OpenStreetMap; street-level imagery; Google/Bing/Yandex layers
- A date picker for the daily satellite imagery (stage 1 always shows
  yesterday's, the latest complete day): later stage
- Detailed (10 m) satellite imagery: EOX's free tile servers are now
  non-commercial only and OnNepal is commercial. Revisit with an EOX
  commercial licence or self-hosted 2016 CC BY imagery if users ask for it.

## Anti-goals

- **Depending on tile servers whose policies forbid production use**
  (tile.openstreetmap.org, OpenTopoMap, Nominatim). If traffic grows, those
  break or get us blocked. Everything the map needs either comes from our own
  R2 or from a service that explicitly allows open use.
- Any API key or paid service.
- Slowing the rest of the site: the map libraries load only on `/map`.

## Constraints and facts (verified 2026-12-09)

- Stack: Next.js App Router on vinext/Cloudflare Workers; R2 bucket
  `onnepal-images`; Tailwind v4; site design system in `globals.css`.
- The worker's `Env` types `IMAGES` as the Images-optimization binding while
  `wrangler.jsonc` binds `IMAGES` to the R2 bucket. Don't reuse that name for
  tiles: add a **new R2 binding `TILES` → bucket `onnepal-images`**, files
  under the `tiles/` prefix. No new bucket.
- All of these answered with CORS allowed from onnepal.com:
  - AWS Terrain Tiles (terrarium PNG, `s3.amazonaws.com/elevation-tiles-prod`):
    open data, attribution required.
  - NASA GIBS WMTS (public domain, explicitly open use):
    `gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/{YYYY-MM-DD}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`
    (note y before x; max zoom 9, ≈250 m/pixel; returned 200 for 2026-12-08
    and -09).
  - (Rejected: EOX Sentinel-2 cloudless tiles. Its free endpoints are
    non-commercial only; only the 2016/17 data is CC BY 4.0.)
  - Protomaps fonts (`basemaps-assets`), including **Noto Sans Devanagari**.
- Protomaps publishes a daily planet build (`build.protomaps.com/YYYYMMDD.pmtiles`,
  ODbL data); `pmtiles extract` (Homebrew `pmtiles`) cuts Nepal out by bbox.
- Boundaries: `openknowledgenp/localboundaries` (MIT; provinces, districts,
  local levels, protected areas; GeoJSON/TopoJSON). It follows **Nepal's
  official 2020 map**: Byas Rural Municipality (Darchula) spans 80.53–81.11°E,
  29.87–30.47°N, i.e. includes Kalapani, Lipulekh and Limpiyadhura.
  Properties: `GaPa_NaPa` (name), `Type_GN`, `DISTRICT` (upper case),
  `Province`, `STATE_CODE`.
- OSM via Overpass (ODbL): 124 `route=hiking` relations, 3,148 `natural=peak`
  with `ele`, ~3,948 hospital/clinic nodes in Nepal.
- Production writes from the agent's shell were blocked before
  (`wrangler --remote`). The R2 upload may have to be run by the user; the
  build script prints the exact commands.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Host a fork of nakarte (Leaflet 1.0.3 + Knockout) on a subdomain | Every tool on day one, but a second codebase on a 2017 stack, off-brand, raster tiles from third-party servers, our data needs new layers in its framework |
| **B (chosen)** | **Own `/map` on MapLibre GL with a self-hosted Nepal vector basemap in R2; port nakarte's tools** | More build work; free and reliable at any traffic, 3D terrain, our datasets built in, matches the site |
| C | Leaflet + plugins on public raster tiles | Fastest, but the tile servers' policies forbid it at scale: breaks exactly when it succeeds |

## Decisions made with the user

- **Border: Nepal's official 2020 map**, including Kalapani, Lipulekh and
  Limpiyadhura. Hide the Protomaps basemap's own country-boundary lines
  (OSM's line) and draw the national outline from our boundary data, so the
  map matches Nepal's official position. The data pages must agree:
  replace the Natural Earth `NEPAL_RING` in `src/lib/open-data-extra.ts`
  (used to keep fire hotspots inside Nepal, and the fires-page SVG map) with
  an outline derived from the same boundary data (simplified to ~1 km).
  The user delegated this choice; it's the right default for a Nepali
  public portal.
- **Satellite: NASA GIBS daily imagery** (public domain), not EOX (see
  non-goals). The user delegated this choice too.
- Approach B over A/C (user's pick).

## Design

### Libraries (all permissive)

`maplibre-gl` (BSD-3), `pmtiles` (BSD-3), `@protomaps/basemaps` (BSD-3, style
generator), `maplibre-contour` (BSD-3, contour lines from the DEM in the
browser), `@tmcw/togeojson` (BSD-2, GPX/KML import). GPX/KML export, UTM
conversion and distance math are small hand-written helpers with unit tests.

### Data build (offline script, re-run quarterly)

`scripts/map/build-tiles.sh` (+ small Node/Python helpers), run on a dev
machine with `pmtiles` and `tippecanoe` from Homebrew:

1. **Basemap**: `pmtiles extract` the latest Protomaps build to Nepal's bbox
   (≈ 79.9,26.2 → 88.3,30.6) → `nepal-basemap-YYYYMMDD.pmtiles`. Target max
   zoom 15; drop to 14 if the file exceeds what a single R2 upload accepts
   (MapLibre overzooms fine).
2. **Overlays**: download boundaries (TopoJSON) + Overpass extracts (hiking
   routes as merged lines with name/name:ne/distance, peaks with name/ele,
   hospitals/clinics with name/type), then `tippecanoe` them into one
   `nepal-overlays-YYYYMMDD.pmtiles` with one layer per dataset.
3. **Search index**: a compact JSON (`nepal-places-YYYYMMDD.json`: name, Nepali
   name if present, kind, lon/lat, bbox for areas) for local levels,
   districts, provinces, cities, peaks and treks.
4. **Fonts/sprites**: copy the needed Protomaps fonts (incl. Devanagari) and
   sprites.
5. Print the `wrangler r2 object put onnepal-images/tiles/... --remote`
   commands, and a one-line change to the manifest (below).

Versioned filenames make caches safe; a tiny manifest
(`src/lib/map/manifest.ts`: current basemap/overlay/index filenames + build
date) is committed, so switching versions is a code deploy.

### Serving (builder-check answer: keep per-view cost near zero)

Range requests through a Worker can't be edge-cached (the Cache API won't
store 206s, and Workers run before the CDN), so each tile would cost a Worker
invocation plus an R2 read every time. Instead, follow Protomaps' standard
Cloudflare pattern:

- Worker route **`/tiles/{name}/{z}/{x}/{y}.mvt`** (in `worker/index.ts`,
  before the Next handler): open the versioned `.pmtiles` in R2 (binding
  `TILES`) with the `pmtiles` library (R2 range reads under the hood, header
  and directory cached in memory), return the single tile with
  `Content-Type: application/x-protobuf`, gzip handled per the archive
  header, `Cache-Control: public, max-age=31536000, immutable` (filenames are
  versioned), and store it with the **Cache API** keyed on the URL, so repeat
  views of a tile are served from the edge with no R2 read. Empty tiles → 204.
- **`/tiles/{name}/tilejson.json`** returns TileJSON (bounds, min/max zoom,
  vector layers) for MapLibre sources.
- Fonts, sprites and the search index are small static files under
  `/tiles/static/...`, served from R2 the same way (whole-file Cache API).
- Add `/tiles/` to the middleware skip list. Same origin, so no CORS.
- Live overlays read the existing `/api/data/earthquakes`, `/fires`,
  `/weather` endpoints. Change: `/api/data/weather` places gain `lat`/`lon`.

### The page

- `src/app/map/page.tsx`: server component with metadata (SEO: "Map of
  Nepal: trekking routes, peaks, boundaries, live data"), rendering a
  full-viewport client component loaded with `dynamic(..., { ssr: false })`,
  so MapLibre never ships on other pages. Slim site header stays; no footer.
- Satellite (today): GIBS tiles for **yesterday's Kathmandu date** (today's
  swaths are still arriving), maxzoom 9 with MapLibre overzoom beyond, label
  layers from the basemap drawn on top, legend note: "NASA daily imagery,
  ~250 m: shows smog, snow, smoke; not detail".
- Default view: all of Nepal, Streets base, local-level boundaries off,
  province boundaries on, live overlays off. Labels in English, with a
  नेपाली toggle *if* Protomaps' Devanagari support renders correctly (the
  builder verifies; if it doesn't, ship English-only and note it).
- Layout: layers panel (base map radio + overlay checkboxes with legends) as
  a right sidebar on desktop and a bottom sheet on mobile; a tool rail on the
  left (measure, draw, import, locate, search); a profile panel at the bottom
  when a track is selected; an info popup on click.
- Links out: each live overlay's legend links to its `/data/<slug>` page; the
  data pages get a "View on map" link (`/map#…&o=quakes`).
- Nav: "Map" added to the site header next to Data.

### Elevation profile

Sample the route every ~30 m (cap ~2,000 samples), fetch terrarium tiles at
z12 (≈ 30 m/pixel in Nepal), decode with `OffscreenCanvas`/`createImageBitmap`
(`elev = R·256 + G + B/256 − 32768`), bilinear-interpolate, smooth lightly
before summing ascent/descent. Render as an SVG area chart; hovering the
chart moves a marker on the route.

### State and sharing

The URL hash holds `z/lat/lon/bearing/pitch`, `b=` base, `o=` overlay keys,
`t=` drawn tracks (Google encoded polyline, capped length; beyond that the
link says tracks were too long to share). localStorage remembers the last
view and layer choice.

### Attribution (always visible, compact)

"© OpenStreetMap contributors (ODbL) · Protomaps · Terrain: Mapzen/AWS Terrain
Tiles (sources listed) · Imagery: NASA EOSDIS GIBS ·
Boundaries: Open Knowledge Nepal (MIT) · USGS · NASA FIRMS · Open-Meteo".
Shown per active layer where practical.

### Testing

Unit tests (vitest) for: hash encode/decode, distance/area, UTM and DMS
conversion, terrarium decoding and ascent/descent, GPX/KML export
round-trip, search ranking, the tiles route (z/x/y parsing, 204 for empty
tiles, cache headers), and that the new Nepal outline contains
Kalapani/Lipulekh points and still excludes nearby Indian towns. Manual
browser check on desktop and mobile of every tool and overlay, and a
production check after deploy.

## Left to the builder

Exact tippecanoe flags and zoom ranges per layer; overlay styling within the
site palette; panel component structure; how many search results and their
ranking details; whether contours come from `maplibre-contour` or are
pre-built; cache TTLs; whether to bundle a static fallback if `/tiles` is
unavailable in local dev (e.g. a dev-only mode that reads the files from a
local folder).
