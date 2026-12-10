# Saved Routes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signed-in members can save map routes to their account, reopen them on any device, and download them as GPX or KML.

**Architecture:** One D1 table (`saved_routes`) holding an encoded polyline per route, a small owner-only JSON API under `/api/routes`, a client hook that the map's Routes dock and the `/saved` page both use. Validation and simplification are pure functions in `src/lib/map/saved-routes.ts`, shared by browser and server.

**Tech Stack:** Next.js App Router on vinext, Drizzle on D1, Zod-free hand validation (two fields), vitest, MapLibre (existing).

**Spec:** `docs/superpowers/specs/2026-12-10-saved-routes-design.md`

## Global Constraints

- Saved routes are private: every API handler needs a session, and a route that is not the caller's answers 404. No route name is ever rendered to another person.
- Limits: 50 routes per member; 10,000 points per route; name 1–80 characters after trimming.
- Geometry on the wire and in the table: `encodePolyline(points)` at precision 5 (`src/lib/map/hash.ts`).
- API responses carry `Cache-Control: private, no-store`.
- If `saved_routes` does not exist: `GET /api/routes` → `{ routes: [] }`; writes → 503. The map must keep working.
- vinext: never throw `notFound()`/`redirect()`; return a `Response`.
- No new dependencies.
- Nothing changes for signed-out visitors except one line: "Sign in to keep routes on all your devices" linking to `/login?next=/map`.

## Review Focus

1. **Double click on Save** → one row, not two: the button is disabled while its request is in flight.
2. **Session expired or signed out in another tab** → Save answers 401: notice "Sign in again to save this route"; the route stays on the map.
3. **Saved route deleted on another device**, then Show or Save changes here → 404: notice "That saved route no longer exists", it leaves the list, and a route on the map loses its `savedId` so Save works again.
4. **Garbage or oversized `geometry`** (not a string, 1 MB of junk, one point, latitude 500) → 400 with a message; nothing throws.
5. **List cannot load** (offline, 500) → the dock still works; the saved section shows "Couldn't load your saved routes" with a Retry link.

---

### Task 1: Route rules (pure logic)

**Files:**
- Create: `src/lib/map/saved-routes.ts`
- Test: `tests/map/saved-routes.test.ts`

**Interfaces:**
- Produces:
  - `MAX_SAVED_ROUTES = 50`, `MAX_ROUTE_POINTS = 10_000`, `MAX_ROUTE_NAME = 80`, `MAX_GEOMETRY_CHARS = 200_000`
  - `cleanRouteName(raw: unknown): string | null` — trims, collapses runs of whitespace, removes control characters; null when not a string or outside 1–80 characters
  - `parseRouteGeometry(encoded: unknown): { ok: true; points: LngLat[]; lengthM: number } | { ok: false; error: string }`
  - `simplifyToCap(points: LngLat[], cap?: number): { points: LngLat[]; simplified: boolean }`
  - `interface SavedRouteSummary { id: string; name: string; lengthM: number; pointCount: number; updatedAt: number }` (epoch seconds)

- [ ] **Step 1: Write the failing tests**

```ts
describe('cleanRouteName', () => {
  test('trims and collapses whitespace', () => expect(cleanRouteName('  Annapurna   circuit \n')).toBe('Annapurna circuit'));
  test('rejects empty, non-strings and over 80 characters', () => {
    expect(cleanRouteName('   ')).toBeNull();
    expect(cleanRouteName(42)).toBeNull();
    expect(cleanRouteName('x'.repeat(81))).toBeNull();
    expect(cleanRouteName('x'.repeat(80))).toHaveLength(80);
  });
  test('drops control characters', () => expect(cleanRouteName('Lang\u0000tang')).toBe('Langtang'));
});

describe('parseRouteGeometry', () => {
  const line: LngLat[] = [[85.3, 27.7], [85.4, 27.8], [85.5, 27.9]];
  test('round-trips an encoded line and measures it', () => {
    const r = parseRouteGeometry(encodePolyline(line));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.points).toHaveLength(3); expect(r.lengthM).toBeGreaterThan(20_000); }
  });
  test('rejects non-strings, one point, too many points, junk and oversize input without throwing', () => {
    expect(parseRouteGeometry(null).ok).toBe(false);
    expect(parseRouteGeometry(encodePolyline([[85, 27]])).ok).toBe(false);
    expect(parseRouteGeometry(encodePolyline(Array.from({ length: 10_001 }, (_, i) => [85 + i * 1e-5, 27] as LngLat))).ok).toBe(false);
    expect(parseRouteGeometry('\u0001\u0002 not a polyline').ok).toBe(false);
    expect(parseRouteGeometry('?'.repeat(200_001)).ok).toBe(false);
  });
  test('rejects points that are not on Earth', () => {
    expect(parseRouteGeometry(encodePolyline([[85, 27], [85, 500]])).ok).toBe(false);
  });
});

describe('simplifyToCap', () => {
  test('leaves a short line alone', () => {
    const r = simplifyToCap([[85, 27], [85.1, 27.1]]);
    expect(r).toEqual({ points: [[85, 27], [85.1, 27.1]], simplified: false });
  });
  test('brings a long recording under the cap, keeping both ends', () => {
    const long = Array.from({ length: 50_000 }, (_, i) => [85 + i * 1e-5, 27 + Math.sin(i / 40) * 1e-4] as LngLat);
    const r = simplifyToCap(long, 1000);
    expect(r.simplified).toBe(true);
    expect(r.points.length).toBeLessThanOrEqual(1000);
    expect(r.points.length).toBeGreaterThan(10);
    expect(r.points[0]).toEqual(long[0]);
    expect(r.points.at(-1)).toEqual(long.at(-1));
  });
  test('a straight line of many points collapses without blowing the stack', () => {
    const straight = Array.from({ length: 200_000 }, (_, i) => [85 + i * 1e-6, 27] as LngLat);
    expect(simplifyToCap(straight, 100).points.length).toBeLessThanOrEqual(100);
  });
});
```

- [ ] **Step 2: Run** `npx vitest run tests/map/saved-routes.test.ts` — expected: FAIL, module not found
- [ ] **Step 3: Implement the four functions.** `simplifyToCap`: Douglas–Peucker with an explicit stack (no recursion), tolerance in degrees starting at `1e-5` and doubling until the result fits the cap. `parseRouteGeometry`: length check before decoding, `decodePolyline` inside try/catch, every coordinate finite with |lat| ≤ 90 and |lon| ≤ 180.
- [ ] **Step 4: Run the tests** — expected: PASS
- [ ] **Step 5: Commit** `feat(routes): rules for saved routes`

### Task 2: Table, queries and API

**Files:**
- Modify: `src/lib/db/schema.ts` (add `savedRoutes` after `bookmarks`)
- Create: `drizzle/0022_saved_routes.sql` (hand-written, `CREATE TABLE IF NOT EXISTS`, same header note as `0021_data_history.sql`)
- Create: `src/lib/db/queries/saved-routes.ts`
- Create: `src/app/api/routes/route.ts`, `src/app/api/routes/[id]/route.ts`
- Test: `tests/saved-routes-api.test.ts` (the response-shaping helpers only)

**Interfaces:**
- Consumes: Task 1's `cleanRouteName`, `parseRouteGeometry`, `MAX_SAVED_ROUTES`, `SavedRouteSummary`
- Produces:
  - Table columns exactly as in the spec: `id`, `user_id`, `name`, `geometry`, `point_count`, `length_m`, `created_at`, `updated_at` (integers are epoch seconds); index `saved_routes_user_idx` on `user_id`
  - Queries: `listRoutes(db, userId): Promise<SavedRouteSummary[]>` (newest `updated_at` first), `countRoutes(db, userId)`, `getRoute(db, userId, id)` (with `geometry`, null when not the caller's), `createRoute(db, userId, { name, geometry, pointCount, lengthM }): Promise<string>`, `updateRoute(db, userId, id, patch): Promise<boolean>`, `deleteRoute(db, userId, id): Promise<boolean>`, `isMissingTable(err: unknown): boolean`
  - `GET /api/routes` → `{ routes: SavedRouteSummary[] }`
  - `POST /api/routes` `{ name, geometry }` → 201 `{ id }` | 400 `{ error }` | 401 | 409 `{ error: 'You can keep up to 50 routes. Delete one to save another.' }` | 503
  - `GET /api/routes/<id>` → `{ route: SavedRouteSummary & { geometry: string } }` | 404
  - `PATCH /api/routes/<id>` `{ name?, geometry? }` → `{ ok: true }` | 400 | 404
  - `DELETE /api/routes/<id>` → `{ ok: true }` | 404

- [ ] **Step 1: Look at the dev-server fault with non-GET API requests** (30 minutes at most). Reproduce with `curl -X POST -H 'content-type: application/json' -d '{}' http://localhost:5180/api/bookmarks` ("fetch failed" from miniflare). Try: a request without `Expect`/chunking, `--http1.1`, Node version, and the vinext/Cloudflare plugin issue trackers. If a config fix exists, apply it and correct the line in CLAUDE.md. If not, record what was tried in the PR and verify writes after deploy.
- [ ] **Step 2: Write the failing test** for `isMissingTable`: true for `new Error('D1_ERROR: no such table: saved_routes')` and for an error whose `cause.message` says the same; false for other errors and non-errors.
- [ ] **Step 3: Add the schema, migration and queries.** Every query filters by `user_id`; `updateRoute`/`deleteRoute` return whether a row was the caller's.
- [ ] **Step 4: Add the route handlers.** Session via `getSession()`; body parsed inside try/catch (bad JSON → 400); `POST` counts before inserting; `PATCH` with neither field → 400; every response through one local `json(body, status)` helper that sets `Cache-Control: private, no-store`.
- [ ] **Step 5: Apply the migration to the local database and check reads.** `npx wrangler d1 execute onnepal-db --local --file drizzle/0022_saved_routes.sql`, then `curl -i localhost:5180/api/routes` → 401 signed out. `npx vitest run` → PASS.
- [ ] **Step 6: Commit** `feat(routes): saved_routes table and owner-only API`

### Task 3: Save and reopen on the map

**Files:**
- Create: `src/components/map/use-saved-routes.ts`
- Modify: `src/lib/map/tracks.ts` (`Track` gains `savedId?: string; dirty?: boolean`)
- Modify: `src/lib/map/hash.ts` (add `savedRouteIdFromHash`)
- Modify: `src/components/map/map-tools.tsx` (Routes dock), `src/components/map/nepal-map.tsx` (pass the id), `src/components/map/map.css`
- Test: `tests/map/hash.test.ts` (add cases)

**Interfaces:**
- Consumes: Task 2's API; Task 1's `simplifyToCap`, `SavedRouteSummary`
- Produces:
  - `savedRouteIdFromHash(hash: string): string | null` — the value of `r=` when it is 1–64 characters of `[A-Za-z0-9_-]`, else null
  - `useSavedRoutes(): { status: 'signed-out' | 'loading' | 'ready' | 'error'; routes: SavedRouteSummary[]; reload(): void; save(name: string, points: LngLat[]): Promise<Result<{ id: string; simplified: boolean }>>; update(id: string, patch: { name?: string; points?: LngLat[] }): Promise<Result<{ simplified: boolean }>>; remove(id: string): Promise<Result<null>>; load(id: string): Promise<Result<{ name: string; points: LngLat[] }>> }` where `Result<T> = { ok: true; value: T } | { ok: false; status: number; error: string }`
  - `MapTools` prop `openSavedId: string | null`

- [ ] **Step 1: Write the failing tests** for `savedRouteIdFromHash`: `'#map=7/28/84&r=abc_123'` → `'abc_123'`; `'#r='`, `'#r=a b'`, `'#r=' + 'x'.repeat(65)`, `'#map=7/28/84'` → null.
- [ ] **Step 2: Implement it; run** `npx vitest run tests/map/hash.test.ts` → PASS
- [ ] **Step 3: Write `useSavedRoutes`.** Signed-in state from `GET /api/routes` (401 → `'signed-out'`). `save`/`update` run `simplifyToCap` then `encodePolyline`. The list is fetched once on mount and after each change.
- [ ] **Step 4: Wire the dock** as in the spec's sketch. Per route row: **Save** (no `savedId`), **Saved** (has `savedId`, not dirty, shown as plain text), **Save changes** (dirty). Finishing an edit of a saved route sets `dirty`. A "My saved routes" block lists saved routes whose id is not on the map, each with **Show** and **Delete** (one `confirm`). Signed out: the one line from Global Constraints. Buttons are disabled while their request runs. Notices: "Saved to your account", "Saved (simplified to fit)", and the Review Focus wording for 401 and 404.
- [ ] **Step 5: Open by link.** `nepal-map.tsx` reads `savedRouteIdFromHash(location.hash)` once and passes `openSavedId`; `MapTools` loads it when the list status is known, adds it as a track with `savedId`, fits to it, and on 404 or signed-out notifies "That saved route isn't available on this account".
- [ ] **Step 6: Check in the browser** (pane visible) at 1280 and 390 wide: signed out shows the sign-in line and no Save buttons; rows wrap without overlapping the map controls. `npx vitest run` → PASS.
- [ ] **Step 7: Commit** `feat(map): save routes to the account and reopen them`

### Task 4: Routes on the Saved page

**Files:**
- Create: `src/app/saved/saved-routes.tsx`
- Modify: `src/app/saved/page.tsx` (render it above the bookmarks list), `src/app/robots.ts` (add `/saved`, `/api/routes`), `CLAUDE.md`

**Interfaces:**
- Consumes: `useSavedRoutes`, `toGPX`, `toKML`, `formatDistance`

- [ ] **Step 1: Build the section**: heading "Routes", one row per route with name, `formatDistance(lengthM)`, saved date, and **View on map** (`/map#r=<id>`), **GPX**, **KML**, **Rename** (inline input, Enter saves, Escape cancels, `cleanRouteName` before sending), **Delete** (one `confirm`). Empty state: "No saved routes yet. Draw or import one on the map, then press Save." with a link to `/map`. Use the editorial tokens (`.t-meta`, hairline rows), not the old grey utilities.
- [ ] **Step 2: Downloads**: fetch the route, decode, `toGPX([{ id, name, points }])`; file name from the route name with characters outside `[\w\- ]` removed, falling back to `route`.
- [ ] **Step 3: robots and CLAUDE.md**: add the two paths to `PRIVATE`; add `saved_routes` to the tables in use and one line under Map.
- [ ] **Step 4: Check** `/saved` signed out redirects to login as before; `NODE_ENV=production npm run build` passes; `npx vitest run` → PASS; `npx eslint` on the touched files shows no new errors.
- [ ] **Step 5: Commit** `feat(saved): routes section with downloads`

### Task 5: Review and ship

- [ ] **Step 1:** One fresh reviewer reads the branch against the spec and the Review Focus list; fix what it finds.
- [ ] **Step 2:** Push, wait for the Workers Builds check, open the PR. The PR body states which checks were not possible locally and gives the migration command from the spec.
- [ ] **Step 3:** After the owner applies the migration and merges: on the live site, signed out, `GET /api/routes` → 401 and `POST` → 401; the owner (or a provided test account) saves, reopens on a second device, downloads GPX, deletes.
