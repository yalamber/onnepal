# Trek Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A page per trek with facts, an elevation profile, a map and GPX/KML downloads, built from the OpenStreetMap routes the map already has.

**Architecture:** A build script turns `map-build/treks.geojson` into one small committed index (`src/lib/treks/index.json`, facts and profile samples) and one committed geometry file per trek (`public/map-assets/treks/<slug>.json`). Pages render on the server from the index; downloads are written on request by a route handler that reads the geometry file through the assets binding. Pure steps live in `src/lib/treks/` and are tested.

**Tech Stack:** Next.js App Router on vinext, vitest, existing `src/lib/map/` (geo, hash polyline, elevation, tracks), MapLibre (existing component, new embed mode), Node zlib for the script's PNG decoder.

**Spec:** `docs/superpowers/specs/2026-12-10-trek-pages-design.md`

## Global Constraints

- Credit on every page and inside every file: "© OpenStreetMap contributors, ODbL". Every page and file says: "For planning. Do not rely on it for navigation."
- No new dependencies. Scripts run with `npx --yes tsx`.
- Trek geometry never enters the worker bundle: only `index.json` (target under 250 KB) is imported by server code.
- Selection: named, at least 3 km mapped, at least 90% inside Nepal, not excluded by `scripts/map/trek-curation.json`.
- Completeness: `one-line` (1 section); `sections` (2–5 sections, or longest section ≥ 60% of length); `fragmentary` otherwise; curated `partial: true` shows the fragmentary wording.
- Slugs are stable: a relation id seen in the previous index keeps its slug.
- Geometry files: `{ "sections": string[] }`, encoded polylines at precision 5.
- vinext: no thrown `notFound()`/`redirect()`.
- Deploying the code is enough: no upload step, no database change.

## Review Focus

1. **Unknown or malformed slug** (`/treks/nope`, `/treks/../x.gpx`, `/treks/a.gpx.gpx`) → the 404 page or a 404 response; never a 500, never a read outside `map-assets/treks/`.
2. **A trek in many sections** → the GPX has one `<trkseg>` per section and re-imports into the site's own map as that many lines; the page says how many sections.
3. **Trek and file names with XML-special or non-ASCII characters** ("Kanchendjunga 1: Suketar - Base Camp", "&", Devanagari) → valid XML, a safe ASCII file name.
4. **JavaScript off** → facts, profile, notes and download links all present in the HTML.
5. **Signed-in "Save to my routes" on a trek with more than 10,000 points or several sections** → saves the longest section (simplified if needed) and says so; signed out → goes to sign-in and comes back to the page.

---

### Task 1: Joining and classifying (pure)

**Files:** Create `src/lib/treks/join.ts`; Test `tests/treks/join.test.ts`

**Interfaces — Produces:**
- `joinPieces(parts: LngLat[][], gapMeters?: number): LngLat[][]` — sections, longest first; default gap 30
- `completeness(sections: LngLat[][]): 'one-line' | 'sections' | 'fragmentary'`
- `shareInside(sections: LngLat[][], inside: (lon: number, lat: number) => boolean): number` — fraction of length (0–1)

- [ ] **Step 1: Failing tests**: two pieces sharing an end become one line whatever their directions; an exact duplicate (same or reversed) is dropped; three ends meeting at a point are left as three sections; ends 20 m apart join and ends 80 m apart do not; result is ordered longest first; `completeness` for 1, 3, 9-with-70%-longest and 9-even sections gives `one-line`, `sections`, `sections`, `fragmentary`; `shareInside` of a line half inside a box is 0.5 ± 0.02.
- [ ] **Step 2:** `npx vitest run tests/treks/join.test.ts` → FAIL (module missing)
- [ ] **Step 3: Implement.** Endpoint index keyed on coordinates rounded to 6 decimals; near-end pass considers only ends that are not already part of an exact junction, nearest pair first.
- [ ] **Step 4:** tests PASS. **Step 5:** Commit `feat(treks): join route pieces into sections`

### Task 2: Facts, slugs, profile, PNG decoding (pure)

**Files:** Create `src/lib/treks/facts.ts`, `src/lib/treks/png.ts`, `src/lib/treks/types.ts`; Test `tests/treks/facts.test.ts`, `tests/treks/png.test.ts`

**Interfaces — Produces:**
- `types.ts`: `interface TrekEntry { slug: string; osmId: number; name: string; nameNe?: string; lengthKm: number; sections: number; longestKm: number; completeness: 'one-line' | 'sections' | 'fragmentary'; partial?: boolean; highM: number | null; lowM: number | null; climbM: number | null; descentM: number | null; districts: string[]; provinces: string[]; protectedAreas: string[]; start: string | null; end: string | null; bbox: [number, number, number, number]; mid: [number, number]; profile: Array<[number, number]> }` (profile pairs are km, metres) and `interface TrekIndex { built: string; treks: TrekEntry[] }`
- `trekSlug(name: string): string`; `assignSlugs(items: Array<{ osmId: number; name: string }>, previous: Record<number, string>): Record<number, string>` (duplicates get `-<osmId>`; previous slugs win)
- `containing(point: LngLat, polygons: Array<{ name: string; rings: LngLat[][][] }>): string | null` and `passesThrough(sections, polygons, stepMeters?): string[]` (names in first-met order)
- `sampleProfile(dists: number[], elev: number[], count?: number): Array<[number, number]>` (default 160; km rounded to 0.1, metres to 1)
- `png.ts`: `decodePng(bytes: Uint8Array): { width: number; height: number; data: Uint8Array }` (RGBA, 8-bit, colour types 2 and 6, non-interlaced; throws on anything else)

- [ ] **Step 1: Failing tests**: slugs (`'Annapurna Circuit'` → `annapurna-circuit`; `'DHORPATAN TREK'` → `dhorpatan-trek`; `'Kanchendjunga 1: Suketar - Base Camp'` → `kanchendjunga-1-suketar-base-camp`; a Devanagari-only name → `trek`); `assignSlugs` keeps a previous slug, suffixes a duplicate, is stable regardless of input order; `containing`/`passesThrough` with two square polygons (a hole excluded); `sampleProfile` length, first/last distances, rounding; `decodePng` round-trips a 2×2 RGB and RGBA image built in the test with `zlib.deflateSync` (all five filter types covered by a second fixture), and rejects a bad signature.
- [ ] **Step 2:** run → FAIL. **Step 3: Implement.** **Step 4:** PASS. **Step 5:** Commit `feat(treks): slugs, lookups, profile sampling, PNG decoder`

### Task 3: Build script and generated data

**Files:** Create `scripts/map/build-treks.ts`, `scripts/map/trek-curation.json`; Generate and commit `src/lib/treks/index.json`, `public/map-assets/treks/*.json`; Modify `public/map-assets/places.json` (trek entries gain `slug`), `public/map-assets/CREDITS.txt`, `scripts/map/build-tiles.sh` (comment naming the new step), `src/lib/map/search.ts` (`Place.slug?: string`); Test `tests/treks/index.test.ts`

**Interfaces — Consumes:** Tasks 1–2; `densify`, `profileStats`, `decodeTerrarium`, `Raster` from `src/lib/map/elevation.ts`; `DEM_TILES` from `style.ts`; `pointInNepal`; `encodePolyline`. **Produces:** `src/lib/treks/index.ts` exporting `TREKS: TrekEntry[]`, `TREKS_BUILT: string`, `trekBySlug(slug: string): TrekEntry | null`, `trekByOsmId(id: number): TrekEntry | null`

- [ ] **Step 1: Failing test** `tests/treks/index.test.ts`: at least 60 treks; slugs unique and match `/^[a-z0-9-]+$/`; every entry has `public/map-assets/treks/<slug>.json` with ≥ 1 section that decodes to ≥ 2 points; `lengthKm ≥ 3`; `index.json` under 250,000 bytes; `manaslu-circuit` exists with `completeness: 'one-line'` and `highM` between 4,800 and 5,400; no entry named like the excluded climbing routes; `trekBySlug('nope')` is null.
- [ ] **Step 2:** run → FAIL (no index).
- [ ] **Step 3: Curation file.** Find relation ids in `map-build/treks.geojson` for: Everest South Col, Everest North Col, the road relation ("… gramin sadak"), and the duplicate pairs (keep the one with more length); list them with `exclude` and a reason. Add `name` fixes for all-caps names.
- [ ] **Step 4: Script.** Order: read → curate → join → select (3 km, 90% inside Nepal) → slugs (reading the previous `index.json` if present) → elevation (zoom 12 terrarium tiles, fetched once each and cached under `map-build/dem-cache/`, 4 at a time, identifies as OnNepalBot; a tile that fails after 2 tries leaves that trek's heights null) → facts → simplify each section to 5 m (reuse `simplifyToCap`'s Douglas–Peucker by exporting it from `saved-routes.ts` as `simplifyLine(points, toleranceDeg)`) → write files → print a table of treks written and relations dropped with reasons. Climb/descent via `profileStats` over ~50 m samples of all sections.
- [ ] **Step 5:** `npx --yes tsx scripts/map/build-treks.ts` → prints the table; test PASS; `npx vitest run` green.
- [ ] **Step 6:** Commit `feat(treks): build script, curation and generated trek data`

### Task 4: Downloads

**Files:** Modify `src/lib/map/tracks.ts`; Create `src/lib/treks/files.ts`, `src/app/api/treks/[slug]/[format]/route.ts`; Modify `src/middleware.ts`; Test `tests/treks/files.test.ts`, `tests/map/tracks.test.ts` (add)

**Interfaces — Produces:**
- `trekGpx(trek: TrekEntry, sections: LngLat[][]): string` and `trekKml(...)`: one track/placemark, one `<trkseg>` (or `<LineString>` in a `<MultiGeometry>`) per section; metadata with name, `https://onnepal.com/treks/<slug>`, the credit and the planning sentence
- `trekFileRequest(pathname: string): { slug: string; format: 'gpx' | 'kml' } | null` — only `/treks/<slug>.gpx|kml` with a slug of `[a-z0-9-]{1,80}`
- Route: `GET /api/treks/<slug>/<format>` → file with `Content-Disposition: attachment; filename="<slug>.<format>"`, `Cache-Control: public, max-age=86400`; 404 JSON for unknown slug or format

- [ ] **Step 1: Failing tests**: GPX for two sections has two `<trkseg>`, parses back through `parseTrackFile` into two tracks with the same point counts; name `A & B <c>` is escaped; credit and planning sentence present; KML likewise; `trekFileRequest` accepts `/treks/manaslu-circuit.gpx`, rejects `/treks/a.gpx.gpx`, `/treks/../x.gpx`, `/treks/A.gpx`, `/treks/a.txt`, `/treks/a/b.gpx`.
- [ ] **Step 2:** FAIL. **Step 3: Implement**; the handler fetches `/map-assets/treks/<slug>.json` from the assets binding (see how `src/lib/cloudflare.ts` exposes bindings) only after `trekBySlug` confirms the slug. Middleware rewrites before the retired-route check.
- [ ] **Step 4:** tests PASS; `curl -i localhost:5180/treks/manaslu-circuit.gpx` → 200, attachment; `/treks/nope.gpx` → 404. **Step 5:** Commit `feat(treks): GPX and KML downloads`

### Task 5: Pages

**Files:** Create `src/app/treks/page.tsx`, `src/app/treks/[slug]/page.tsx`, `src/app/treks/treks.css`, `src/components/treks/profile-chart.tsx` (server SVG), `src/components/treks/trek-map.tsx` (client, lazy), `src/components/treks/save-trek.tsx` (client); Modify `src/components/map/nepal-map.tsx` + `nepal-map-loader.tsx` (embed mode); Test `tests/treks/profile-chart.test.ts`, `tests/treks/copy.test.ts`

**Interfaces — Produces:**
- `profilePath(profile: Array<[number, number]>, width: number, height: number): { line: string; area: string; min: number; max: number }` (pure, in `src/lib/treks/chart.ts`)
- `completenessNote(trek: TrekEntry): string | null` and `factLine(trek: TrekEntry): string` (pure, in `src/lib/treks/copy.ts`)
- `NepalMap` prop `embed?: { sections: LngLat[][]; bbox: [number, number, number, number] }`: no tools, no search, no hash or localStorage reads/writes, layers panel closed, the sections drawn as a line, fitted to `bbox`

- [ ] **Step 1: Failing tests**: `profilePath` starts at the left edge, ends at the right, stays inside the box, handles a flat profile and a 1-point profile without NaN; `completenessNote` wording for the three classes and `partial`; `factLine` for a trek with and without heights.
- [ ] **Step 2:** FAIL. **Step 3: Implement pure parts; PASS.**
- [ ] **Step 4: Pages** per the spec's Pages section, on the editorial tokens (`.page-hero`, hairline tables); list grouped by province, sortable by `?sort=length|height`; metadata and canonical. Unknown slug renders the site's not-found content.
- [ ] **Step 5: Embed mode and Save button** (`useSavedRoutes`; signed-out click goes to `/login?next=/treks/<slug>`).
- [ ] **Step 6: Browser check** at 1280 and 375, and the HTML of `/treks/manaslu-circuit` contains the facts, the SVG, the note (for a sectioned trek) and both download links. **Step 7:** Commit `feat(treks): list and trek pages`

### Task 6: Map links

**Files:** Modify `src/lib/map/overlays.ts` (trek popup rows unchanged; expose `osm_id`), `src/components/map/nepal-map.tsx`, `src/components/map/map-tools.tsx` (search result popup), `src/components/map/feature-popup.ts` (link actions), `src/lib/map/hash.ts` (`trekSlugFromHash`); Test `tests/map/hash.test.ts` (add)

- [ ] **Step 1: Failing tests** for `trekSlugFromHash` (`#trek=manaslu-circuit` → slug; bad characters, empty, over 80 → null).
- [ ] **Step 2: Implement**; popups for a trek with a page get "Details" (link to the page) and "Download GPX" (link to the file); `/map#trek=<slug>` loads the geometry file, draws it as read-only lines and fits; unknown slug → notice.
- [ ] **Step 3: Browser check**; Commit `feat(map): trek popups link to pages and downloads`

### Task 7: Discovery and docs

**Files:** Modify `src/lib/sitemap-paths.ts` (+ test), `src/app/llms.txt/route.ts`, `src/app/openapi.json/route.ts`, `src/components/site-footer.tsx`, `src/components/home/home-panel.tsx`, `src/components/map/layers-panel.tsx`, `src/app/robots.ts` if needed, `CLAUDE.md`

- [ ] **Step 1: Failing test**: sitemap paths include `/treks` and `/treks/<slug>` for every trek.
- [ ] **Step 2: Implement**, add the links named in the spec, document rebuild steps in CLAUDE.md. **Step 3:** `npx vitest run`, `NODE_ENV=production npm run build`, server bundle size noted. Commit `feat(treks): sitemap, links and docs`

### Task 8: Review and ship

- [ ] Fresh whole-branch review against the spec and Review Focus; one fix pass.
- [ ] Push, wait for the Workers Builds check, open the PR, merge (the owner has given standing approval), verify on the live site: list, a one-line trek, a sectioned trek, both downloads, a popup link, the sitemap.
