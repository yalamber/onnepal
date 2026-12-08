# Data Portal Pivot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reposition OnNepal as Nepal's open data portal: live datasets (forex, gold, vegetables, earthquakes, air) with history, dataset pages + JSON APIs, a data-first homepage, and legacy demotion of marketplace surfaces.

**Architecture:** Extends the existing daily-hub pipeline — isolated fetchers → `data_snapshots`/`data_history` in D1 → 20-minute Workers cron with stale-while-revalidate reads → server-rendered pages. No client JS beyond what exists.

**Tech Stack:** Next.js 15 App Router on Cloudflare Workers (vinext), Drizzle/D1, Vitest, Tailwind v4 site classes.

**Spec:** `docs/superpowers/specs/2026-12-08-data-portal-pivot-design.md`

## Global Constraints

- Fetchers never throw: null/[] on failure, `AbortSignal.timeout(8000)`, OnNepalBot UA (copy the contract in `src/lib/nepal-data.ts`).
- D1: max 100 bound params per statement — chunk batch inserts; bind dates as epoch integers, never Date objects, in raw `sql`.
- Factual data only; every dataset page and API names + links source and license (USGS public domain; Open-Meteo CC-BY 4.0; NRB / Kalimati Market Development Board / FENEGOSIDA attributed government/trade publications).
- Retired surfaces: remove links only — routes, schema, data untouched.
- Verify with `NODE_ENV=production npm run build` and `npm run test` before each commit lands; commit messages end with the Co-Authored-By line used on this repo.

## Review Focus

- Kalimati page served in English or layout shuffled → parser must return [] (snapshot keeps last good data), never NaN prices. Test pinned in Task 1.
- A Kathmandu-day boundary (UTC evening) must not write history rows under the wrong day. Test pinned in Task 2 (uses `kathmanduDayIso`).
- USGS quake with null `mag` or `place` (common for fresh events) must not crash the page or API. Test pinned in Task 1.
- `/api/data/<unknown>` must 404 with JSON, not 500 (vinext notFound bug — return a response, never throw). Covered in Task 3 steps.
- Empty `data_history` (first deploy) must render every dataset page without trend sections rather than erroring. Covered in Task 4 verification sweep.

---

### Task 1: Parsers and fetchers (`src/lib/open-data.ts`)

**Files:**
- Create: `src/lib/open-data.ts`
- Test: `tests/open-data.test.ts`

**Interfaces:**
- Produces:
  - `devanagariToNumber(s: string): number | null` — handles `"रू ६५.००"`, `"१,२३४.५"`, plain ASCII; null on garbage.
  - `interface VegPrice { name: string; nameEn: string | null; unit: string; min: number; max: number; avg: number }`
  - `parseKalimatiHtml(html: string): VegPrice[]` — pure; [] when no `commodityPriceParticular` table rows parse.
  - `fetchKalimatiPrices(): Promise<VegPrice[]>` — GET `https://kalimatimarket.gov.np/price`, parse.
  - `interface Quake { mag: number; place: string; timeMs: number; depthKm: number; url: string; id: string }`
  - `mapUsgsFeatures(geojson: unknown): Quake[]` — pure; skips features with null mag/place.
  - `fetchNepalQuakes(now: Date, days?: number): Promise<Quake[]>` — USGS FDSN, bbox 26.3–30.5 / 80.0–88.3, `minmagnitude=4`, default 90 days, newest first.
  - `VEG_STAPLES: Array<{ match: string; en: string }>` — ~15 staples; `match` is a substring of the Nepali commodity name (गोलभेडा ठूलो → Tomato (big), आलु रातो → Potato (red), प्याज सुकेको → Onion (dry), etc.); `nameEn` filled when matched.

- [ ] **Step 1: Write failing tests** in `tests/open-data.test.ts`:

```ts
import { devanagariToNumber, parseKalimatiHtml, mapUsgsFeatures } from '@/lib/open-data';

test('devanagariToNumber converts rupee-prefixed Devanagari decimals', () => {
  expect(devanagariToNumber('रू ६५.००')).toBe(65);
  expect(devanagariToNumber('१,२३४.५०')).toBe(1234.5);
  expect(devanagariToNumber('42.5')).toBe(42.5);
  expect(devanagariToNumber('n/a')).toBeNull();
});

test('parseKalimatiHtml extracts rows from the price table', () => {
  const html = `<table id="commodityPriceParticular"><tr><th>कृषि उपज</th><th>ईकाइ</th><th>न्यूनतम</th><th>अधिकतम</th><th>औसत</th></tr>
  <tr><td>गोलभेडा ठूलो(भारतीय)</td><td>केजी</td><td>रू ६०.००</td><td>रू ७०.००</td><td>रू ६५.००</td></tr></table>`;
  const rows = parseKalimatiHtml(html);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ unit: 'केजी', min: 60, max: 70, avg: 65 });
  expect(rows[0].nameEn).toMatch(/Tomato/);
});

test('parseKalimatiHtml returns [] on unrecognized layout', () => {
  expect(parseKalimatiHtml('<html><body>No table</body></html>')).toEqual([]);
  expect(parseKalimatiHtml('<table id="commodityPriceParticular"><tr><td>x</td></tr></table>')).toEqual([]);
});

test('mapUsgsFeatures skips null-mag features and maps fields', () => {
  const gj = { features: [
    { id: 'a', properties: { mag: 4.6, place: '12 km NE of Kathmandu, Nepal', time: 1700000000000, url: 'https://u' }, geometry: { coordinates: [85.3, 27.7, 10] } },
    { id: 'b', properties: { mag: null, place: null, time: 1700000000001, url: 'https://u2' }, geometry: { coordinates: [85.3, 27.7, 12] } },
  ]};
  const q = mapUsgsFeatures(gj);
  expect(q).toHaveLength(1);
  expect(q[0]).toMatchObject({ mag: 4.6, depthKm: 10, id: 'a' });
});
```

- [ ] **Step 2: Run** `npm run test -- tests/open-data.test.ts` — expect FAIL (module not found).
- [ ] **Step 3: Implement** the interfaces above in `src/lib/open-data.ts`. Parsing: regex over `<tr>`/`<td>` like the gold scraper (no DOM lib); rows with any null numeric field are skipped; a row set where no row parses → [].
- [ ] **Step 4: Run** the test file — expect PASS. Also run the full `npm run test` — no regressions.
- [ ] **Step 5: Live-probe check (no commit gate):** `node`-less sanity via a scratch script or the dev server later; acceptable to defer to Task 4's sweep.
- [ ] **Step 6: Commit** `feat: open-data fetchers (Kalimati, USGS) with parsers`.

### Task 2: Storage, history, cron (`data_history`, queries, refresh route)

**Files:**
- Modify: `src/lib/db/schema.ts` (add `dataHistory` table), `src/app/api/cron/refresh/route.ts`
- Create: `src/lib/db/queries/open-data.ts`, drizzle migration via `npm run db:generate`
- Test: `tests/open-data-history.test.ts` (pure day-key logic only)

**Interfaces:**
- Consumes: Task 1 fetchers/types; `kathmanduDayIso(now: Date): string` from `src/lib/festivals.ts` (exists on main).
- Produces in `src/lib/db/queries/open-data.ts`:
  - `refreshKalimati(db, now): Promise<number>` — fetch, snapshot key `kalimati` `{ rows, fetchedAt }`; if rows nonempty also upsert `data_history` rows `key='veg:<en-slug>'` (staples only, payload `{avg}`) for `kathmanduDayIso(now)`.
  - `refreshQuakes(db, now): Promise<number>` — snapshot key `quakes`.
  - `recordNumbersHistory(db, snap: NumbersSnapshot, now): Promise<void>` — upserts `gold` (`{tola, silver}`) and `air` (`{aqi, tempC}`) rows for the Kathmandu day.
  - `getKalimatiFresh(db, now): Promise<{ rows: VegPrice[]; fetchedAt: number } | null>`; `getQuakesFresh(db, now)` — same SWR shape as `getNumbersFresh` (stale: kalimati 6h, quakes 1h; stale beats empty).
  - `getHistory(db, key: string, days: number): Promise<Array<{ day: string; payload: Record<string, number | null> }>>` — ascending by day.
- Schema: `data_history (key TEXT, day TEXT, payload TEXT, PK(key, day))` — composite primary key, plus index on `key`.

- [ ] **Step 1: Failing test** `tests/open-data-history.test.ts` for the exported pure helper `historyKeyForStaple(nameEn: string): string` (`'Tomato (big)'` → `'veg:tomato-big'`) and re-exported day pinning: assert `kathmanduDayIso(new Date('2026-12-08T20:00:00Z'))` is `'2026-12-09'` (UTC evening = next KTM day).
- [ ] **Step 2: Run** it — FAIL.
- [ ] **Step 3: Implement** schema table + `npm run db:generate`; apply locally with `npx wrangler d1 execute onnepal-db --local --file=./drizzle/<new>.sql`; implement queries file.
- [ ] **Step 4: Run** tests — PASS; full suite green.
- [ ] **Step 5: Wire cron:** in `refresh/route.ts` add the three refreshers to the `Promise.allSettled` (numbers result feeds `recordNumbersHistory`), extend the logged summary.
- [ ] **Step 6: Commit** `feat: open-data storage, history table, cron wiring`.

### Task 3: JSON APIs (`/api/data/[slug]`)

**Files:**
- Create: `src/app/api/data/[slug]/route.ts`

**Interfaces:**
- Consumes: Task 2 `get*Fresh`/`getHistory`, `getNumbersFresh`, Task 4's forex needs nothing here.
- Produces: GET `/api/data/forex|gold|vegetables|earthquakes|air` → `{ dataset, updatedAt: number | null, source: { name, url, license }, data }`; unknown slug → 404 JSON `{ error }` (returned, not thrown). `gold` and `air` include `history` (90 days). Cache header `public, max-age=300`.

- [ ] **Step 1:** Implement the route (switch on slug; source map constant `DATASET_SOURCES` exported from `src/lib/open-data.ts`).
- [ ] **Step 2: Verify** with dev server: `curl localhost:5180/api/data/vegetables | jq .source`, `curl -s -o /dev/null -w '%{http_code}' localhost:5180/api/data/nope` → 404.
- [ ] **Step 3: Commit** `feat: /api/data/<slug> JSON endpoints`.

### Task 4: Dataset pages + catalog

**Files:**
- Create: `src/app/data/page.tsx` (catalog), `src/app/data/forex/page.tsx`, `src/app/data/gold/page.tsx`, `src/app/data/vegetables/page.tsx`, `src/app/data/earthquakes/page.tsx`, `src/app/data/air/page.tsx`
- Create: `src/components/data/trend-svg.tsx` (server component; generalize the `/remit` UsdTrend sparkline: props `{ points: Array<{ label: string; value: number }>, unit: string }`)
- Modify: `src/lib/nepal-data.ts` (bring in `fetchForexHistory` from PR #20 commit 76f8e25)

**Interfaces:**
- Consumes: Tasks 1–3; `fetchForexHistory(iso3, now, days)`; `NepalNumbers` component; site classes (`page-hero`, `page-shell`, `t-eyebrow`, table style from /remit in PR #20).
- Produces: pages, each with: headline figures, table/list, trend where history exists (render nothing when `getHistory` is empty), source + license footer line, link to its `/api/data/<slug>`.

- [ ] **Step 1:** `git cherry-pick -n 76f8e25` is NOT used (it drags the whole diaspora-depth commit); instead copy from that commit only `fetchForexHistory` into `nepal-data.ts` (`git show 76f8e25:src/lib/nepal-data.ts`).
- [ ] **Step 2:** Build the six pages. Vegetables: staples table first (nameEn + Nepali, min/avg/max), full list in `<details>`, Devanagari kept. Earthquakes: list with mag badge, place, relative time, USGS link. Forex: full NRB table + USD/GBP/AUD 30-day trends. `revalidate = 300` on all; forex/gold money-framing line ("verify with the source before acting").
- [ ] **Step 3: Verify** in the Browser pane: all six routes render with live data, no console errors; `/data` catalog lists five datasets + festivals + embassies links with freshness.
- [ ] **Step 4: Commit** `feat: /data catalog and dataset pages`.

### Task 5: PR #20 salvage (embassies, guides, consular corner) and /remit absorption

**Files:**
- Create: `src/lib/embassies.ts`, `src/app/embassies/page.tsx`, `scripts/seed-guides-2.sql` — copy verbatim from `76f8e25` (`git show 76f8e25:<path> > <path>`).
- Modify: `src/app/city/[slug]/page.tsx` — apply the consular-corner section from `76f8e25` (missions + guides columns), and per spec §2 drop the sections that link retired surfaces (CategoryGrid, quick jumps, hero search/stats wired to listings). v1 city page = hero (community/local flavor), consular corner (abroad only), voices, link to `/data` and `/diaspora`.
- Create: `src/app/remit/page.tsx` as a thin page that links/redirects to `/data/forex` (simple `redirect('/data/forex')`? vinext redirect works server-side — if `redirect()` throws through vinext like `notFound()` does, render a link page instead; check behavior in the preview).

**Interfaces:**
- Consumes: `missionsForDiasporaCity(slug)`, `MOFA_URL`, `NEPAL_MISSIONS`, `MISSION_REGIONS` as defined in 76f8e25.

- [ ] **Step 1:** Copy files; seed guides locally (`npx wrangler d1 execute onnepal-db --local --file=./scripts/seed-guides-2.sql`).
- [ ] **Step 2: Verify**: `/embassies`, `/city/dubai` consular corner, 4 guide pages, `/remit` → lands on `/data/forex` content.
- [ ] **Step 3: Commit** `feat: embassies directory, guides batch 2, consular corner (salvaged from #20)`.

### Task 6: Homepage, nav, footer, llms.txt — the repositioning

**Files:**
- Modify: `src/app/page.tsx`, `src/components/navbar.tsx`, `src/components/site-footer.tsx`, `src/app/llms.txt/route.ts`, `src/app/layout.tsx` (site metadata), `src/app/diaspora/page.tsx` (numbers link → `/data/forex`)

**Interfaces:**
- Consumes: existing home components (`NepalNumbers`, `NewsDigest`, today-card pieces), Task 4 pages.

- [ ] **Step 1: Homepage**: hero = "Nepal, in numbers." + BS date + headline chips (USD, gold, KTM AQI, tomato & potato avg from kalimati snapshot, latest quake chip only when M≥4.5 within 7 days); dataset catalog cards (five live + festivals + embassies); festival countdown band; news digest. Reuse existing sections/components; delete marketplace hero/category-grid/community sections from the home page only.
- [ ] **Step 2: Nav**: primary links Data, News, Festivals, Guides (`/voices?category=Guide`), Diaspora, Embassies. Footer Browse column: same + Voices, Cities; marketplace links removed. Each retired surface's listing page gets one shared `<LegacyNotice />` line ("This section is no longer featured; it remains available for existing posts.") — no other changes to those pages.
- [ ] **Step 3: llms.txt**: browse list reordered data-first; add `/data` + `/api/data/<slug>` docs; drop retired surfaces from the browse list (API endpoint lines for them may stay, marked legacy).
- [ ] **Step 4: Metadata**: root layout title/description to data-portal positioning.
- [ ] **Step 5: Verify** homepage + nav in preview, light regression sweep of kept + legacy routes (all 200).
- [ ] **Step 6: Commit** `feat!: reposition homepage and nav around open data`.

### Task 7: Final verification and PR

- [ ] **Step 1:** `npm run test` green; `npm run lint` clean on touched files; `NODE_ENV=production npm run build` clean.
- [ ] **Step 2:** Full route sweep (kept, new, legacy, api) all 200/404-as-designed; screenshot homepage + /data for the PR.
- [ ] **Step 3:** Push `claude/data-portal`, open PR (body: spec summary, licensing section, deploy steps: remote migration SQL + seed-guides-2 + note the Workers Builds blocker), close #20 with a pointer comment.
