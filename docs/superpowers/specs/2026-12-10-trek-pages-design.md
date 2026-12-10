# Trek pages with downloads: design

Date: 2026-12-10. Size: a project.

## Intent

When someone searches the map for a trek they get a popup and nothing more.
The owner wants each trek to have its own page with real details and a file
they can download and take with them. These pages need no account and no
moderation, and they are the site's best chance at search traffic from
trekkers ("annapurna circuit gpx", "manaslu trek map").

## What exists today

- `scripts/map/fetch-overlays.ts` pulls every OpenStreetMap hiking route
  relation in Nepal (122, of which 105 are named) and writes
  `map-build/treks.geojson`; the lines go into the overlay tiles and the
  names into the search index (`public/map-assets/places.json`, kind `trek`).
- Each trek is a bag of unordered pieces (Annapurna Circuit: 436). A spike
  that joins pieces end to end (never through a junction) gives: 39 treks as
  one line, 44 as 2–5 sections, 22 as more. About nine are fragments in
  OpenStreetMap itself (under 3 km mapped, e.g. "Lower Dolpo Circuit").
  All treks together are about 228,000 points; the largest about 13,000.
- **Coverage is what OpenStreetMap has as named route relations.** Checked
  on 2026-12-10: there is no relation in Nepal named Everest Base Camp,
  Poon Hill, Upper Mustang or Gokyo (any route type), so widening the fetch
  would not add them. Annapurna Circuit exists but is in about 15 sections
  with gaps of up to 13 km (road stretches the relation leaves out).
  Present and reasonably mapped: Manaslu Circuit, Annapurna Base Camp,
  Langtang, Helambu, Mardi Himal, Tilicho, Kanchenjunga, Dhaulagiri, Upper
  Dolpo and about 80 more.
- The map can already draw a route, show its elevation profile, and write
  GPX/KML/GeoJSON (`src/lib/map/tracks.ts`). Signed-in members can save
  routes (`saved_routes`, 10,000-point cap with simplification).

## Goals

- A page per trek at `/treks/<slug>` and a list at `/treks`.
- Each page, readable without JavaScript: name, length, highest and lowest
  point, total climb and descent, an elevation profile, the districts and
  protected areas it passes through, where it starts and ends, how complete
  the mapped line is, the source and licence, and the date of the data.
- The trek on a map on the page, and a link to open it on the full map.
- Download as GPX and KML by a plain link (works from a search result, a
  shared link, or with JavaScript off).
- From the map: a trek's popup and search result link to its page and its
  GPX.
- Signed-in members can add a trek to their saved routes.
- Trek pages are in the sitemap.

## Non-goals

- Adding treks OpenStreetMap does not have as named routes (Everest Base
  Camp, Poon Hill, Upper Mustang, Gokyo). A follow-up could trace these by
  hand along OpenStreetMap paths; the owner decides whether launch waits
  for that.

- Written descriptions, difficulty grades, day-by-day itineraries, permit
  and cost information, photos. (Possible later as curated content.)
- Fixing OpenStreetMap's gaps, or choosing a "main" route through junctions.
- Peaks pages.
- User reviews, comments, ratings, uploads.

## Anti-goals

- Presenting a fragmentary line as a complete trek. A page must say plainly
  when the mapped line is in sections or incomplete.
- A download that implies it is safe to navigate by. Every page and every
  file says it is for planning.
- A build step that must be remembered at deploy time. Deploying the code
  must be enough.

## Constraints

- Data is © OpenStreetMap contributors, ODbL: credit on every page and
  inside every downloaded file. Elevation comes from the AWS terrain tiles
  already used by the map (credit as the map does).
- No new runtime dependencies; nothing that bundles another esbuild
  (CLAUDE.md). Scripts run with `npx --yes tsx`.
- Worker bundle stays small: trek geometry must not be compiled into it.
- vinext: no thrown `notFound()`; unknown slugs return the site's 404 JSX
  with a 404 status where the framework allows, as other pages do.

## Approaches considered

1. **Generated data committed with the code; files made on request**
   (chosen by the builder; the owner left the how to us). A build script
   writes one compact geometry file per trek into `public/map-assets/treks/`
   and one small index (facts and profile samples) into `src/lib/treks/`.
   Pages render from the index. `GET /treks/<slug>.gpx|.kml` builds the file
   in the worker from the trek's geometry file and is cached. About 2 MB in
   the repository; deploys with the code.
2. **Files in R2, versioned like the map tiles.** Keeps the repository
   smaller, but adds an upload step that must be run before each deploy that
   changes treks. Rejected for that step.
3. **Rows in D1.** Needs a production data load and gives nothing the files
   do not. Rejected.

## Design

### Build: `scripts/map/build-treks.ts`

Input: `map-build/treks.geojson`, `map-build/districts.geojson`,
`map-build/protected.geojson`. Run after `fetch-overlays.ts`; documented in
`build-tiles.sh`. Pure steps live in `src/lib/treks/` so they are tested:

- **Join** each relation's pieces into as few lines as possible: drop
  duplicate pieces, join where exactly two ends meet, then join ends that
  are within 30 m of each other. Sections are ordered longest first. Never
  join through a junction of three or more ends.
- **Select**: named relations with at least 3 km mapped and at least 90% of
  their length inside Nepal's outline (`pointInNepal`). Others get no page
  (their lines stay on the map layer as today).
- **Curate** (builder's call): a small committed file,
  `scripts/map/trek-curation.json`, keyed by OpenStreetMap relation id, with
  `exclude` (and a reason: climbing route, road, duplicate), `name` (display
  name fix, e.g. "DHORPATAN TREK" → "Dhorpatan Trek") and `partial: true`
  (an unbroken line that is plainly only part of the trek). The first pass
  excludes the Everest South Col and North Col climbing routes, the one
  relation that is a road, and the older of each duplicate pair. The build
  prints every named relation it dropped and why.
- **Slug** from the name (lowercase, ASCII, hyphens); a repeated slug gets
  the OpenStreetMap relation id appended. Slugs must stay stable between
  builds: the script reads the previous index and keeps the slug for a
  relation id it has seen before.
- **Elevation**: sample the terrain tiles along each section (about every
  50 m, zoom 12). Decode the terrarium PNGs with a small decoder written for
  the script (Node's zlib; no dependency). Smooth lightly before summing
  climb and descent so noise does not inflate them.
- **Facts**: length; highest and lowest point; total climb and descent
  (summed over sections in their stored direction, and labelled as
  direction-dependent only when the trek is one line); the districts and
  protected areas any section passes through; the municipality and district
  containing each end of the longest section (from
  `map-build/locallevels.geojson`; the site's city list is too coarse, with
  the nearest city typically 50 km away); bounding box. Village names
  (Syabrubesi, Besisahar) are not in the data and are left for later.
- **Completeness**: `one-line` (a single section), `sections` (2–5, or the
  longest section is at least 60% of the length), `fragmentary` (otherwise).
  A curated `partial: true` shows the fragmentary wording whatever the class.
- **Profile samples**: about 160 evenly spaced (distance, elevation) pairs
  along the longest section, for the page's chart.

Output:

- `public/map-assets/treks/<slug>.json`: `{ sections: string[] }`, each an
  encoded polyline (precision 5), simplified to about 5 m tolerance.
- `src/lib/treks/index.json`: one entry per trek with the facts, the profile
  samples, the OpenStreetMap relation id and the build date. Target: under
  250 KB.
- `public/map-assets/places.json`: trek entries gain `slug`.

Both outputs are committed. `CREDITS.txt` gains a line for the trek files.

### Pages

- **`/treks`** says near the top, in plain words, that the list is the
  treks OpenStreetMap has as named routes, and that some well-known treks
  (it names Everest Base Camp and Upper Mustang) are not in it yet.
- **`/treks`**: the list, grouped by region (province of the longest
  section's midpoint), each row with name, length, highest point and a
  completeness mark. Sort by length or height through the query string (no
  client code needed). Intro line says where the data comes from.
- **`/treks/<slug>`**:
  - Title and one line of plain facts ("146.8 km, highest point 5,106 m, in
    Gorkha and Manang").
  - The download buttons: GPX, KML. A third button, "Save to my routes",
    for signed-in members (uses the saved-routes API with the longest
    section; says so when the trek has several sections).
  - The map: the existing map component in a new embedded, read-only mode
    (no tools, no link or local-storage writes; `NepalMap` takes no props
    today, so this mode is part of the work), lazy-loaded, showing the
    trek's sections; "Open on the full map" link.
  - The elevation profile as server-rendered SVG from the profile samples.
  - Facts table: length, highest, lowest, climb, descent, districts,
    protected areas, start and end places, number of sections.
  - On every page, beside the length: "Length of the line as mapped in
    OpenStreetMap", since an unbroken line can still be only part of a trek.
  - A completeness note when not `one-line`, in plain words: "OpenStreetMap
    has this trek in 4 separate sections; the download keeps them as
    separate segments" or, for `fragmentary`, "Only parts of this trek are
    mapped."
  - Source line: © OpenStreetMap contributors (ODbL), link to the relation,
    data date; "For planning. Do not rely on it for navigation."
- Unknown slug: the site's not-found page.
- Metadata: title "<Name> trek: map, elevation profile and GPX"; canonical
  URL; `ExerciseAction`-free, plain `Place`/`TouristTrip` JSON-LD is left to
  the builder's judgement and may be omitted.

### Downloads

`GET /treks/<slug>.gpx` and `.kml`, served by a route handler (rewritten in
`middleware.ts` the way `/voices/<slug>.md` is):

- Reads `/map-assets/treks/<slug>.json` through the assets binding, decodes,
  writes one track with one segment per section (`toGPX`/`toKML` extended to
  take segments and a description).
- GPX metadata carries the name, the page link, the copyright and licence,
  and the "for planning" sentence. Elevation is not included in the file
  (profile heights are from a terrain model, not surveyed).
- `Content-Disposition: attachment; filename="<slug>.gpx"`,
  `Cache-Control: public, max-age=86400`. Unknown slug → 404.

### Map

- A trek's popup (click on the line, or a search result of kind `trek`)
  gains "Details" (the page) and "Download GPX" links when the trek has a
  page. Matching is by OpenStreetMap relation id (already a tile property)
  with the search entry's `slug` as the direct path.
- `/map#trek=<slug>` shows a trek's sections on the full map as a read-only
  overlay line and fits the view; it is read once on load, like `r=`.

### Sitemap and housekeeping

- `staticSitemapPaths()` gains `/treks` and one entry per trek (from the
  index).
- `llms.txt` and the OpenAPI description mention the trek pages and files.
- `CLAUDE.md`: a short "Treks" note under Map (where the data comes from,
  how to rebuild, that slugs are stable).
- Header navigation is not changed in this project; `/treks` is linked from
  the map layer panel's "Trekking routes" row, the homepage panel's "On the
  map" list, and the footer.

## Testing

- Pure logic test-first: joining (duplicates, two-end joins, near-end
  joins, junctions left alone), slugs and their stability, completeness
  classes, climb/descent with smoothing, district/protected-area lookup,
  profile sampling, the PNG decoder against a known tile, GPX/KML with
  several segments and the licence text.
- The index is checked by a test: every entry has a geometry file, every
  slug is unique, lengths are positive, the file is under its size target.
- Pages checked in the browser at desktop and phone widths, with
  JavaScript off for the facts, profile and download links.
- Downloads opened in a GPX reader (re-imported into the site's own map as
  the check).

## Shipping

One pull request. No database change. The owner approves the merge.

## Left to the builder

Exact page layout within the site's design system, chart styling, the
smoothing window, simplification tolerance, how the list is grouped when a
trek spans provinces, wording of notes, and whether to add JSON-LD.

## Update, 2026-12-10 (during the build)

Research found that OpenStreetMap does hold Everest Base Camp (relation
1189003) and Three Passes (3777292), as "superroutes" whose legs are unnamed
route relations. Both are now built from their legs, which are hand-listed
in `scripts/map/trek-curation.json`. Poon Hill, Upper Mustang and the Gokyo
valley route have no relation; tracing them along OpenStreetMap paths with a
routing engine (BRouter was tested and works) is a follow-up. Protected
areas are shown only where the incomplete source data finds one.
