# OnNepal → Nepal Open Data Portal — pivot design

**Date:** 2026-12-08 · **Status:** awaiting review · **Branch:** `claude/data-portal`

## 1. Vision

OnNepal repositions as **Nepal's open data portal**: the place people — and AI
agents — check Nepal's live numbers and reference data.

- **Live data**: NRB forex (+ history), gold/silver, Kalimati wholesale
  vegetable prices, earthquakes (USGS), Kathmandu air quality & weather.
- **Reference data**: festival calendar (BS), embassies & consulates, cities.
- **Context**: aggregated news headlines (link out), practical guides
  (consular/process, in the existing Voices system), the diaspora hub.

Tagline direction: *"Nepal, in numbers."* / Nepali-first details stay (BS
date, Devanagari, rupee formatting).

## 2. What stays, what retires

**Stays (data-adjacent):** `/news`, `/festivals` + `/festival/<slug>`,
`/voices` (guides especially), `/diaspora`, `/embassies` (from PR #20),
`/cities` + `/city/<slug>` (reframed as city data/community landings),
auth/account plumbing.

**Retires (v1 = demoted to legacy, not deleted):** `/directory`,
`/classifieds`, `/jobs`, `/events`, `/places`, `/pros`, `/lost-found`,
`/discussions`, the business dashboard + `name.onnepal.com` subdomain product,
`/create-business`, business onboarding.

“Retire” concretely in v1:
- Removed from navbar, homepage, footer, and llms.txt browse list.
- Routes keep responding (bookmarks don’t break); pages get a small
  “legacy” note. No schema changes, no data deletion. Reversible.
- Actual route sunset / data export is a separate later decision.

City pages drop the listing-category grid (those surfaces are legacy) and
instead show: city numbers where available (weather/AQI via Open-Meteo for
major cities), consular corner (diaspora cities), guides, news.
*(v1 keeps this minimal: hero + consular corner + guides + link home.)*

## 3. Information architecture

```
/                     Portal home: BS date, headline numbers, dataset
                      catalog, festival countdown, news digest
/data                 Dataset catalog: name, blurb, freshness, source, license
/data/forex           Today’s NRB rates (all tracked corridors) + 30/90-day
                      trends (NRB history API). Absorbs /remit’s content;
                      /remit redirects or links here.
/data/gold            Today’s FENEGOSIDA gold/silver + accumulated trend
/data/vegetables      Kalimati daily wholesale table (all commodities,
                      staples highlighted) + staple trends as history accrues
/data/earthquakes     Recent quakes in/near Nepal (USGS, M≥4, 90 days)
/data/air             Kathmandu AQI + weather now; trend as history accrues
/festivals            (existing) the festival dataset
/embassies            (from PR #20) the missions dataset
```

APIs (JSON, public, read-only, documented in llms.txt + openapi.json):
`/api/data/forex|gold|vegetables|earthquakes|air`, keeping `/api/nepal-now`
as the one-call summary. Response envelope: `{ dataset, updatedAt, source:
{name, url, license}, data }`.

## 4. Data layer

**New fetchers** (same isolation contract as `nepal-data.ts` — null/[] on
failure, 8s timeouts, never throw):
- `fetchKalimatiPrices()` — parse `kalimatimarket.gov.np/price` HTML table
  (115 rows verified Dec 2026), convert Devanagari numerals; keep Nepali
  commodity names, map ~15 staples to English.
- `fetchNepalQuakes()` — USGS FDSN API, bbox lat 26.3–30.5 / lon 80.0–88.3,
  M≥4, last 90 days. Public domain.

**Storage:**
- `data_snapshots` (exists): adds keys `kalimati`, `quakes`.
- **New** `data_history` table: `(key TEXT, day TEXT 'YYYY-MM-DD', payload
  TEXT JSON, PK(key, day))`. Cron upserts one row per Kathmandu-day for:
  gold (tola prices), veg staples (avg per staple), air (AQI/temp). Forex
  history is NOT stored (NRB API serves it). Drizzle migration required.

**Refresh:** extend `/api/cron/refresh` (existing */20 Workers cron) with the
two fetchers + history upserts. Staleness: kalimati 6h, quakes 1h (matches
numbers’ SWR pattern via `get*Fresh` fallbacks, so pages self-heal if cron
misses).

**Licensing rules (hard constraints):**
- Factual data only — numbers, magnitudes, dates. No article text, images,
  or creative content from upstreams.
- Every dataset page and API response names + links its source of record and
  license: USGS (public domain), Open-Meteo (CC-BY 4.0, attributed), NRB /
  Kalimati Market Development Board / FENEGOSIDA (government/trade-body
  factual publications, attributed).
- Each page carries “verify with the source before acting on it” framing
  where money is involved.

## 5. Homepage & brand

- `/` rebuilt data-first: hero = BS date + today’s headline chips (USD, gold,
  KTM AQI, tomato/potato avg, latest quake if M≥4.5 in 7 days), then dataset
  catalog cards, festival countdown, English/Nepali news digest.
- Metadata/llms.txt/about copy updated to the data-portal positioning.
- Navbar: Data, News, Festivals, Guides, Diaspora, Embassies. Legacy surfaces
  out of nav.

## 6. PR #20 disposition

Don’t merge wholesale. Cherry-pick into this branch: `src/lib/embassies.ts` +
`/embassies` page, guides batch 2 seed (`scripts/seed-guides-2.sql`),
`fetchForexHistory`, the consular-corner city section. `/remit` is absorbed
by `/data/forex` (plus the diaspora hub’s links updated). Then close #20
with a comment pointing here.

## 7. Step zero — the deploy blocker

Cloudflare Workers Builds have failed for every branch since ~Sep 2026
(proven env drift: a no-op commit off main also failed). Until diagnosed,
merges don’t deploy. Needs one of: the Cloudflare plugin authorized (`/mcp`)
so Claude can read build logs, or the user pastes the failing build log from
the dashboard. Fix lands before or with this pivot’s PR.

## 8. Non-goals (v1)

NEPSE index, fuel prices (NOC page is client-rendered; revisit if an
endpoint is found), maps/visual geo, CKAN/census bulk datasets, holidays
table, paid/featured anything, retiring routes outright, mobile app.

## 9. Rollout order

1. Fix/diagnose Workers Builds (step zero — can proceed in parallel with dev).
2. Data layer: fetchers, `data_history` migration, cron wiring, APIs.
3. Dataset pages + `/data` catalog.
4. Cherry-picks from PR #20; absorb /remit into /data/forex.
5. Homepage + nav/footer/llms.txt repositioning; legacy demotion.
6. Verify (preview sweep, prod build), PR, seed guides remotely post-merge.
