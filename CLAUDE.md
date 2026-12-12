# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**OnNepal.com** is Nepal's open data and map portal ("Nepal, in numbers").

1. **Homepage = the map**, with a "Today in Nepal" panel beside it (Nepali date, exchange rates, gold, fuel and vegetable prices, Kathmandu air and weather, headlines). On phones the panel is a bottom sheet.
2. **Datasets** at `/data/<slug>`: forex, gold, vegetables, fuel, air, weather, earthquakes, fires, economy, population. Each has a page, a JSON API (`/api/data/<slug>`) and a source/licence line.
3. **Map** at `/map`: self-hosted vector basemap, terrain, daily satellite, Nepal overlays and tools (measure, route + elevation profile, GPX/KML, search, share link). **Treks** at `/treks/<slug>`: a page per trekking route with facts, profile and GPX/KML downloads.
4. **Content**: voices/guides, news (RSS aggregation), festivals, embassies, cities and diaspora pages, events and places.

The earlier marketplace (classifieds, jobs, lost and found, pros, discussions, business directory, business pages on subdomains, business dashboard) was **retired in December 2026**. Its routes and code are gone; its database tables remain. Old addresses redirect to the homepage (`src/lib/retired-routes.ts`).

The owner does not want to moderate user content. Events and places are **admin-only to post**; comments, reports and private messages were removed. Voices, shared treks, posts on city pages and photos are submitted by members and go live only after admin approval.

## Tech Stack

- **Framework**: Next.js App Router on Vite + vinext (Cloudflare Workers adapter), React 19
- **DB**: Drizzle ORM on Cloudflare D1 (SQLite)
- **Storage**: Cloudflare R2 bucket `onnepal-images`, public at `https://images.onnepal.com/<key>`; map tile archives live under `tiles/`
- **Map**: MapLibre GL v5, PMTiles, Protomaps basemap styles
- **Auth**: JWT via `jose` (HS256) in an httpOnly cookie; bcryptjs for passwords. Do not use `jsonwebtoken` (not Workers-compatible)
- **Styling**: Tailwind CSS v4 plus the site's own tokens and classes in `src/app/globals.css`
- **Validation**: Zod v4. **Tests**: vitest (`tests/`)

## Common Commands

```bash
npm run dev                          # vite dev
NODE_ENV=production npm run build    # production build (use this to verify)
npx vitest run                       # tests
npm run lint                         # eslint
npm run db:generate                  # drizzle migration from schema.ts (may go interactive: hand-write SQL if so)
bash scripts/map/build-tiles.sh      # rebuild map tiles (needs: brew install pmtiles tippecanoe)
```

## Architecture

### Open data (snapshots)

- Fetchers and parsers: `src/lib/nepal-data.ts`, `src/lib/open-data.ts`, `src/lib/open-data-extra.ts`. Contract: 8–20 s timeout, never throw, return null/[] on failure, identify as OnNepalBot.
- Storage: `data_snapshots` (latest payload per key) and `data_history` (one row per key per Kathmandu day; not safe to truncate). Queries in `src/lib/db/queries/daily.ts` and `open-data.ts`.
- Refresh: Workers cron every 20 min → `scheduled` in `worker/index.ts` → `POST /api/cron/refresh` (guarded by `JWT_SECRET`). A second hourly trigger (`?group=heavy`) refreshes fires and World Bank. Pages use stale-while-revalidate getters (`get*Fresh`); the homepage reads cached snapshots only.
- Every dataset names its source and licence in `DATASET_SOURCES`. Only factual, freely reusable data.
- Population by district (`/data/population`, `/api/data/population`, the map's "People per km²" layer) is not a live fetch but a committed table, `src/lib/population/districts.json`, written by `npx --yes tsx scripts/data/build-population.ts` from UNFPA's Common Operational Dataset on Population Statistics on the Humanitarian Data Exchange (CC BY 3.0 IGO) and the map's district shapes (for area). It is a **projection** for its reference year, not census counts: by the source's technical note it was modelled from the 2001 and 2011 censuses before the 2021 results, and it runs high (about 6% above the 2021 census nationally, roughly 1% to 10% in every district, even the 34 that shrank). Everything that shows it says so (`POPULATION_NOTE`, the layer's legend, key, popups and credit line) and shows numbers to two figures (`roundPeople`); the JSON has them in full. The licence asks for its address and a note of changes with every copy: `licenseUrl` on the source, `POPULATION_CHANGES`, and `credit` on the overlay (an empty source `credit-density` that puts UNFPA and the licence in the map's credit line while the layer is on). Areas are ours, not official, and differ by over 10% in a few districts (`AREA_NOTE`). The 2021 census tables themselves are "All rights reserved" with no licence: do not copy them in without the owner's say-so. The map colours districts by a `match` on their name (`densityFill`), so the tiles carry no numbers; the layer is `under` the other overlays. When UNFPA publishes a new year, change `YEAR` and the file address in the script, rebuild, and recheck the sentences in `POPULATION_NOTE` against the new technical note and the census.

### Map

- Tile archives are built by `scripts/map/build-tiles.sh` and uploaded to R2; their names are in `src/lib/map/manifest.ts` (versioned, cached as immutable).
- On onnepal.com the browser reads the archives directly from `images.onnepal.com/tiles/` by range request (bucket CORS rule in `scripts/map/r2-cors.json`). Elsewhere, and as a fallback, tiles come from the worker's `/tiles/` route (`src/lib/map/tile-server.ts`).
- Pure, tested logic lives in `src/lib/map/` (geo, hash state, elevation, tracks, search, style, overlays). UI in `src/components/map/`. The map component is lazy-loaded and compiled out of the server bundle (`nepal-map-loader.tsx`).
- Border: Nepal's official 2020 map (includes Kalapani, Lipulekh, Limpiyadhura). The basemap's own country line is hidden; ours is drawn from the overlay tiles.
- Fonts, sprites and the search index are static files in `public/map-assets/`.
- Clicking the full map where there is no marker opens a card for the spot (`showPlaceCard` in `src/components/map/place-card.ts`; content rules in `src/lib/map/place-card.ts`): local level (or just the district, further out and inside national parks: `districts-hit`), nearest town with its page, height, coordinates, and the forecast for that exact spot. A click with a card open closes it; a second click within 260 ms is a double-click zoom and opens nothing. The card's forecast rows are laid out before it is placed, so it does not grow off the map. View-only maps in pages do not do this.
- "Weather anywhere": `/api/map/forecast?lat=&lon=&elev=` asks Open-Meteo for the grid cell the spot is in (a tenth of a degree, 500 m of height, and only cells that touch Nepal: `forecastCell` in `src/lib/map/point-forecast.ts`, also used by the browser so nearby clicks share one address). Answers are kept half an hour in the Workers cache. Open-Meteo's daily allowance is shared with the rest of the site and the address is public, so each visitor may open 40 new cells an hour (counted under a keyed hash of their network address and the hour, `visitorKey`; the address is not stored), new cells are counted against an hourly and a daily budget in D1 (`api_counters`, `spendBudget`), and after a refusal or failure nothing is asked for five minutes. Wording rules (tested): rain is `rain_sum + showers_sum`, never `precipitation_sum`, which includes snow; snow from 0.5 cm; a thunderstorm is always named; wind is gusts from 40 km/h, not the 10 m mean; days are named by date, not position; "now" is dropped when the answer is over 75 minutes old. The card says it is a model forecast for an area about 11 km across, for which height, not an official warning, and links Open-Meteo.
- One-tap layer buttons (`LayerChips`, list in `QUICK_LAYERS`) sit in a row under the search box and switch the same layers as the Layers panel. Anything placed near the top of the map must leave room for that row (the phone spotlight dock starts at 102 px).
- Essentials (petrol pumps, banks and ATMs, pharmacies, police, bus parks and airports) come from OpenStreetMap (`overpassEssentialsToGeoJSON`; `npx --yes tsx scripts/map/fetch-overlays.ts --only=essentials` refetches just them) and are drawn as five overlays (`ESSENTIALS` in `overlays.ts`). They have a tile archive of their own (`MAP_TILES.essentials`, source `essentials`): 11,000+ points in the overlays archive more than doubled the weight of a town's tiles for every visitor, and MapLibre only reads a source while one of its layers is visible. Do not move them back into the overlays archive.
- "What is nearest" on the clicked-spot card (hospital, petrol pump, cash machine or bank, pharmacy, police; straight-line, with distance and direction) does not come from the tiles, which only hold what the view has loaded. It reads `public/map-assets/nearby/` (committed; written by `scripts/map/build-nearby.ts`, which `build-tiles.sh` runs): hospitals and essentials sorted into half-degree squares. The browser fetches the square the spot is in and the eight around it, so everything within `NEARBY_REACH_KM` (45 km) is known and nothing further is listed (`src/lib/map/nearby.ts`, `nearestEssentials`); if any square cannot be read, no "nearest" is shown. The card says the places are as mapped in OpenStreetMap and not a complete list (`NEAREST_NOTE`): keep that. "Locate" opens the card where the visitor is (in Nepal only). The card is never taller than the room on the better side of the spot (it scrolls inside itself), and on a phone its side is chosen in `showPlaceCard`, because MapLibre's own choice hangs a wide popup off a narrow map.
- The row of buttons also opens two things that are not layers. "Find a trek" (`trek-finder.tsx`; rules in `src/lib/treks/finder.ts`, facts from `/api/treks/finder`) filters the treks by length, highest point and province, glows the matches in the trek layer, and goes to a picked one (its line is drawn from `public/map-assets/treks/`); on a phone it is a bottom sheet that shrinks to the picked trek. "Photos" (`map-photos.tsx`) puts each page photo and each published member photo at its trek or town as a round pin (`/api/map/photos`, never cached, so a take-down is immediate); pins that would overlap wait for a closer zoom (`declutter`), and photos of the same place share one pin with a count (`groupAt`); pressing one opens the photo viewer with the full credit (a 44 px pin names the photographer and licence in its label only: the one place a photo is shown without visible credit, so the viewer must stay one press away). Pins use a 240 px square copy (`<key>-240.jpg`) that `build-photos.ts` makes with the others; members' photos use their 800 px copy. The homepage cards stay quiet while either is open.
- Our own layers' marker icons (summit, hospital, clinic, fire) are small SVGs in `src/lib/map/icons.ts`, handed to the map at load (`addImage`; ids start with `onn-`), so they need no sprite rebuild. Peaks are icons at every zoom; health facilities and fires are dots from afar and icons up close. A hospital is a white H on red, never a red cross on white (a protected emblem). An overlay's `icon` also shows in the layers panel.
- Treks: `/treks` and `/treks/<slug>` are built from OpenStreetMap hiking routes. `scripts/map/build-treks.ts` (run after `fetch-overlays.ts`; reads `map-build/treks.geojson`) writes committed files: `src/lib/treks/index.json` (facts and profile samples; imported by pages), `src/lib/treks/ids.json` (OSM id → page, for map popups) and `public/map-assets/treks/<slug>.json` (geometry; never import these into server code). `scripts/map/trek-curation.json` holds exclusions, name fixes and the hand-listed "routes of routes" (Everest Base Camp, Three Passes). `scripts/map/trek-traced.json` holds treks OpenStreetMap has no route for (Poon Hill, Upper Mustang, Gokyo), traced by OnNepal with a routing engine along OpenStreetMap paths and checked against each village and pass; they carry `traced` and a negative `osmId`, are not in the overlay tiles, and every page, list row and file says they were traced. After changing treks, also rerun `build-city-facts.ts` (its "treks near" lists come from the trek geometry). Slugs are kept stable between builds. Downloads `/treks/<slug>.gpx|kml` are written on request (`src/lib/treks/files.ts`, rewritten in `middleware.ts`). `NepalMap` has a view-only `embed` mode used on trek pages; `/map#trek=<slug>` shows a trek on the full map.
- Treks shared by members: a signed-in member uploads a GPX/KML at `/treks/suggest`; it is stored in `trek_suggestions` as `pending` and is not public. An admin reviews it at `/admin/treks` (publishing works out heights and a profile in the admin's browser and stores them); approved treks get `/treks/shared/<slug>` and downloads, credited to the member's display name under CC BY 4.0, and say they are a member's unverified recording. Members can withdraw their own at any time. Rules and file writers: `src/lib/treks/shared.ts`; queries: `src/lib/db/queries/shared-treks.ts`.
- City pages (`/city/<slug>`): Nepal cities show an embedded map (`embed` mode with overlays), district/province/elevation and nearby treks from `src/lib/city-facts.json` (written by `scripts/map/build-city-facts.ts`; every city is placed by hand in `CITY_COORDS`, and the script fails if one is missing), a five-day forecast and nearby treks (`src/lib/treks/near.ts`). Diaspora cities show a currency converter at NRB reference rates (`src/lib/convert.ts`). `/festivals.ics` is the festival calendar file (`src/lib/festivals-ics.ts`).
- Saved routes: signed-in members keep routes in `saved_routes` (encoded polyline, private to the member) through `/api/routes`; rules in `src/lib/map/saved-routes.ts`, client hook `src/components/map/use-saved-routes.ts`. `/map#r=<id>` opens one for its owner. Route names are never shown to anyone else.

### Photos on trek and city pages

- Each trek and city page can show one photo from Wikimedia Commons, credited under it: caption, photographer, licence (linked), a link to the file on Commons, and "Resized and cropped". Only CC BY, CC BY-SA, CC0 and public-domain files (`allowedLicence`); the photographer must be named when the licence asks for credit (`usablePhoto` in `src/lib/photos/credit.ts`).
- Verified means both: the data ties the photo to the place, and a person has looked at it and read its Commons description. Treks: a camera position within 1 km of the trek's line (positions typed to two decimals or fewer do not count). Cities: a photo taken within 5 km of the centre, or the picture Wikidata keeps for a place of that name within 10 km (the city, its district, a park or landmark in it). No people as the subject, collages, maps, signs or interiors.
- Refused automatically: non-free licences, Commons copyright warnings (no freedom of panorama in that country, deletion requests). In countries without freedom of panorama, prefer streets and landscapes to a single modern building. Credits use the photographer's own requested wording when the file gives it; where their terms ask for something the fields do not carry (read the file page), set `author` on the pick.
- Pages the camera-position search left without a photo can take one found by name: `npx --yes tsx scripts/photos/find-by-name.ts` searches Commons for the names in `scripts/photos/name-terms.json` and keeps only files whose own title or description names the place. Many names also mean something else (Ripa, Gaur, Sela), so read each description. Such picks carry `"named"` (the name the file gives). Distant views of a named peak are not enough. Flickr (through Openverse) was tried for the remote treks and had nothing usable.
- Flow: `npx --yes tsx scripts/photos/find-candidates.ts [trek|city] [slug…]` lists candidates in `map-build/photos/` (not committed) → choose by eye and record in `scripts/photos/picks.json` (`"trek:<slug>"` or `"city:<slug>"` → `"File:….jpg"`, or `{ "file", "caption" }`) → `npx --yes tsx scripts/photos/build-photos.ts` rereads each credit from Commons, uploads 1600 and 800 px copies to R2 under `photos/`, and writes `src/lib/photos/index.json`. Never hotlink Commons.
- `build-photos.ts --check` rereads every credit and reports any that changed on Commons; run it now and then.
- To replace a photo, change its pick and rebuild (the new copy gets a new address). To remove one, delete its pick and rebuild. The build writes nothing if any pick fails. Old copies stay in R2: ask the owner before deleting objects there.

### Photos shared by members

- A signed-in member shares a photo at `/photos/submit`, optionally tagged to a trek, a Nepal town or a city abroad (`"trek:<slug>"`/`"city:<slug>"`, `src/lib/member-photo-places.ts`). The browser makes two JPEG copies (1600 and 800 px on the long side; the photo must be at least 1200 px) on a canvas, which drops the camera data and GPS position; the server checks their sizes and strips any camera data left (`src/lib/jpeg.ts`). Rules: `src/lib/member-photos.ts`; queries: `src/lib/db/queries/member-photos.ts`; storage: `src/lib/helpers/member-photo-storage.ts`.
- Nothing is public until an admin publishes it at `/admin/photos`. Copies are kept privately in R2 under `member-photos-private/<id>-<random>` (never served by `/api/images`; `/api/photos/<id>/image` serves them only to the owner and admins). Publishing copies them to `photos/members/<id>-<random>` (a new address each time, cached for 5 minutes only, so a take-down is gone from the image host within 5 minutes; do not lengthen it). Taking down deletes the public copy first and keeps the private one; a member's withdrawal deletes the public copy first, then the record and the private copy. If the public copy cannot be deleted, nothing changes and the action can be retried. The server keeps only the picture: every APP segment except JFIF, ICC and Adobe, every comment, and anything after the end of the image is dropped.
- The gallery at `/photos` (`force-dynamic`) shows members' photos first, then the Commons photo of every trek and city page in an order reshuffled once a day (`buildGallery` in `src/lib/photos/gallery-items.ts`, server only; the browser half is `gallery.ts`). It has filters kept in the address (`?show=`, `?place=`), rows that keep each photo's shape, a viewer (`photo-viewer.tsx`, a `<dialog>`) and "Today's photo". Every tile names the photographer and licence (`tileCredit`), and the viewer and "Today's photo" carry the full credit with its links (`PhotoCredit`): do not show a photo without them.
- Long pickers use `Combobox` (`src/components/ui/combobox.tsx`: type to narrow, grouped, keyboard and screen-reader friendly; logic in `src/lib/ui/combobox.ts`, tested in `tests/photos/gallery.test.ts`). Short ones (month, year) are native selects with the `dd-select` class. Do not use `<input type="month">`: Safari and Firefox on desktop show it as a plain text box.
- Published photos are CC BY 4.0, credited to the display name stored when they were shared. They appear in the gallery, in "Photos from members" on their place's page, and an admin can make a landscape one the page photo (one per place; it replaces the Commons photo). Trek and city pages read them in the browser from `/api/photos?place=` (uncached), so take-downs are immediate; the page's sharing image stays the Commons one.

### Embassies and worker help

- `/embassies` and the diaspora city pages show each mission's address, phones, emails and hours from `src/lib/mission-contacts.ts`, with the date they were read (`CONTACTS_CHECKED`). Rules are in that file's header: only what the mission publishes on its own site, numbers as written (local-format numbers are marked `local` and not linked; WhatsApp-only numbers never become call links), offices and roles but no staff names or personal mobiles, and nothing the site states two ways.
- `npx --yes tsx scripts/check-mission-contacts.ts` rereads every source page (Nepali and English views) and lists numbers and emails that are gone. It does not compare hours or street addresses. Every few months: run it, reread hours and addresses by eye on the source pages, fix the table, and only then move `CONTACTS_CHECKED`.
- `src/lib/worker-help.ts` is the "Help for Nepali workers abroad" block (Foreign Employment Board, Department of Foreign Employment, Department of Consular Services), shown on `/embassies#workers` and on city pages in the Gulf, Malaysia, South Korea and Japan (`showsWorkerHelp`). Recheck it by hand against the three sites' contact pages.

### Posts by members on city pages

- On the pages for cities abroad, a signed-in member can post a place, an event, a tip, a question, or an answer to a question, from `/city/<slug>/post`. Posts go into `city_posts` as `pending` and are not public; an admin publishes or declines them at `/admin/city-posts`, and the member is notified. Members can withdraw their own at any time (a question takes its answers with it).
- Rules (kinds, lengths, plain text only, one optional web link for places and events, events dropped after their day) are pure and tested in `src/lib/city-posts.ts`; queries in `src/lib/db/queries/city-posts.ts`. Posts are credited to the display name stored when they were sent.
- The board (`src/components/city/city-board.tsx`) fetches `/api/city-posts?city=<slug>` in the browser, uncached, so a withdrawn or taken-down post is gone at once even though the city page itself is cached. Do not move the posts into the cached page.
- Nepal city pages do not take posts (`canPostToCity`).

### Homepage

`src/app/page.tsx` renders `HomeShell` (client: layout, collapse, phone sheet) with `HomePanel` (server-rendered almanac) as its child. "Show" rows switch map layers through the URL hash.

"Happening now" on the homepage map: the page builds a short list on the server (`buildSpotlights` in `src/lib/map/spotlight.ts`, pure and tested) from cached data: recent earthquakes and fire hotspot clusters at their own coordinates, headlines that name a town (`placeInHeadline`, English and Nepali, whole words, with a skip list for names that are usually something else), and voices tagged with a Nepal town. `src/components/map/map-spotlight.tsx` puts a dot at each and shows one card at a time (its own element over the map, moved with the dot; not a MapLibre popup, which would lose keyboard focus between cards), taking turns every 7 s while the reader is not using the map. The timing rule is `cycleStep` in `src/lib/map/spotlight-cycle.ts` (tested; that module holds what the browser needs, so the town tables stay on the server). Cards go quiet for 12 s after any click, drag, zoom or rotate, never move the map, hide while a drawing tool, another popup or the map search has the reader, skip dots under the map's controls, and can be paused, stepped or closed (closing lasts the browser session). Fire cards name the place the fires page names (the hotspots' own `near`). Voices older than 90 days are left out. Air and weather cards come from the cached weather board (17 towns, `nepal-weather` snapshot): the two towns with the worst air when it is above US AQI 100 (readings older than 6 h are dropped), and the most notable weather of the next three days at up to three towns, each labelled "A forecast, not an official warning". "Heavy" rests on the forecast amount (50 mm of rain, 20 cm of snow: `precipitation_sum`, `snowfall_sum`), never on the weather code alone; rain, snow and storms need a 60% chance; towns at 2,500 m and above get heavy snow only; a cold-day card needs a high of 15°C or less below 500 m; "today" cards stop at 6 pm Nepal time. Air cards say the reading is a modelled estimate. `aqiLabel` uses the US categories, including "Very unhealthy" for 201–300. On phones the card docks beside the tool column. Only the homepage passes `spotlights` to `NepalMap`; `/map` has none.

### Auth and accounts

- Sign-up: display name, email, password. Login and sign-up return to `/`, or to a same-site `?next=` path (`safeNextPath`).
- `getSession()` reads the `auth_token` cookie. `requireAdmin()` (`src/lib/helpers/admin-auth.ts`) guards admin APIs and event/place posting.
- `/account` is the account settings page. `/saved` lists saved routes, events and places. `/admin` covers voices and users.

## Database

Tables in `src/lib/db/schema.ts`. In use: `users`, `voices`, `events`, `places`, `bookmarks`, `saved_routes`, `trek_suggestions`, `city_posts`, `member_photos`, `api_counters`, `notifications`, `news_items` and related, `data_snapshots`, `data_history`, password-reset tables. The retired marketplace and business tables are still defined and populated but nothing reads them; do not drop them without the owner's say-so.

Workflow: edit `schema.ts` → generate or hand-write a migration in `drizzle/` → apply to production D1 (the owner may need to run remote writes) → build → push.

## Cloudflare

- D1 `onnepal-db` as `DB`; R2 `onnepal-images` as `IMAGES` and `TILES`; secret `JWT_SECRET`
- Routes `onnepal.com/*` and `*.onnepal.com` (root address only, so `images.onnepal.com/<key>` goes straight to R2). The root of any subdomain other than `www` and `images` redirects to the main site. Do not widen the subdomain route to `/*` without checking it does not take over the images host
- Deploys automatically on push to `main` (Workers Builds). **Read the PR's "Workers Builds" check before merging**: a failed build does not deploy

## Design System

The public site uses the editorial tokens in `globals.css`: paper background, Fraunces display serif (`.t-display`), Inter Tight body, JetBrains Mono for small meta labels (`.t-meta`, `.t-eyebrow`), teal accent (`--accent`), hairline borders, `--r-*` radii. Reuse `.page-hero`, `.page-shell`, `.btn`, `.pill` before inventing new patterns. Spacing on the map uses 12 px gaps between controls.

Older pages (events, places, account, admin) still use plain Tailwind greys; move them toward the tokens when you touch them.

## Common Gotchas

- **Missing pages are real 404s**: call `notFound()` from `next/navigation` in a page; it renders the nearest `not-found.tsx` (root, or per section: treks, shared treks, voices, festivals, cities) built on `NotFoundView`. vinext ignores `metadata` on `not-found.tsx` (it adds `noindex` itself), so `NotFoundView` sets the tab title in the browser. Only call `notFound()` when a lookup worked and found nothing; a failed query should throw, not claim the page is gone (the error page is served with status 200 and is marked `noindex`). `redirect()` works too. In API routes, still return a `Response`.
- **D1**: at most 100 bound parameters per statement (chunk batch inserts); bind epoch integers, not `Date`s, in raw `sql`.
- **Tailwind v4**: unlayered CSS beats utilities regardless of specificity (a `padding` shorthand in a plain class will zero a `pb-24`).
- **Zod for nullable DB fields**: use `.nullish()`. Image fields store the R2 key, not a URL (`z.string().max(500)`); render with `imageUrl(key)`.
- **Do not add `tsx` (or anything bundling another esbuild) as a dependency**: it breaks clean installs on Cloudflare. Run scripts with `npx --yes tsx`.
- **Browser-only libraries must stay out of the worker bundle**: load them behind `import.meta.env.SSR ? null : lazy(...)`.
- **Local dev**: a non-GET API request that is answered with 401 shows as a 500 "fetch failed" (the dev tooling cannot relay a 401 for a request with a body; production is fine). Signed-in requests work: sign up a throwaway local account. Sign-in needs `JWT_SECRET` in a git-ignored `.dev.vars`. The in-app browser pane must be visible for the map to render.
- **MapLibre cannot shape Devanagari** for our own layers: draw Latin `label` properties on the map and show Nepali names in popups.
- **`src/lib/festivals.ts`** is a hand-curated table for one Bikram Sambat year; re-verify each April.

## Git Workflow

- Development branch: `claude/update-website-design-a6zzi` (per agent instructions)
- Commit format: HEREDOC body, ending with a `https://claude.ai/code/...` session link
- Do not skip hooks, do not force-push, do not amend published commits
