# Saved routes: design

Date: 2026-12-10. Size: a small change (one table, one API, two screens).

## Intent

Give signed-in members something worth having an account for that needs no
moderation: keep the routes they draw or import on the map, open them again
on any device, and download them to their device as a file.

Today a route lives only in the page link (1,500-character budget, so long
routes do not fit) and in one browser's local storage. Nothing is stored on
the site.

## Goals

- A member can save a route from the map, see their saved routes, show one
  on the map, rename it, delete it, and download it as GPX or KML.
- Saved routes follow the member across devices.
- Nothing changes for visitors who are not signed in, apart from one line
  telling them that signing in lets them keep routes.

## Non-goals

- Public routes, galleries, or sharing a saved route by its id. Sharing stays
  as it is: the link (short routes) or an exported file.
- Automatic sync of whatever is on the map.
- Saved pins or personal places on the map (a possible follow-up).
- Folders, tags, notes, photos.
- Keeping elevation and time values from imported files (they are dropped
  today as well; the elevation profile is computed from the terrain).

## Anti-goals

- Any member-written text (a route name) becoming visible to anyone else.
  The owner does not want to moderate.
- A deploy that breaks the map if the new table is not there yet.

## Approaches considered

1. **A database row per route, saved by an explicit button** (chosen by the
   builder; the owner left the how to us). Private by construction, small,
   reuses the polyline encoding the share link already has.
2. **A GPX file per route in R2.** Keeps the original file, but the bucket is
   public (`images.onnepal.com`), so private routes would be readable by
   anyone holding the address. Rejected.
3. **Automatic sync of the whole map state.** No button, but devices can
   overwrite each other and removals spread. Rejected as surprising.

## Design

### Data

New table `saved_routes` (hand-written migration `drizzle/0022_saved_routes.sql`,
matching a new `savedRoutes` in `schema.ts`):

| column | type | notes |
|---|---|---|
| `id` | text, primary key | `generateId()` |
| `user_id` | text, not null | references `users.id`, cascade on delete |
| `name` | text, not null | 1–80 characters, trimmed |
| `geometry` | text, not null | encoded polyline, precision 5 (`encodePolyline`) |
| `point_count` | integer, not null | |
| `length_m` | integer, not null | computed on the server |
| `created_at`, `updated_at` | integer, not null | epoch seconds |

Index on `user_id`.

Limits: 50 routes per member; 10,000 points per route. A longer route
(a multi-day GPS recording) is simplified in the browser before saving
(Douglas–Peucker, tolerance raised until it fits), and the member is told
it was simplified. The server rejects anything over the limits.

### API (all need a session; a route that is not yours is a 404)

- `GET /api/routes` → `{ routes: [{ id, name, lengthM, pointCount, updatedAt }] }`, newest first, no geometry
- `POST /api/routes` `{ name, geometry }` → `{ id }`; 409 with a clear message at the 50-route cap
- `GET /api/routes/<id>` → the route with `geometry`
- `PATCH /api/routes/<id>` `{ name?, geometry? }`
- `DELETE /api/routes/<id>`

The server decodes `geometry` to validate it: at least 2 points, at most
10,000, every point a real latitude/longitude. It recomputes `length_m` and
`point_count` itself. If the table does not exist yet, `GET /api/routes`
answers with an empty list and writes answer 503, so the map keeps working.

Responses are never cached (`Cache-Control: private, no-store`).

### Map (the Routes list in the tools dock)

```
Routes                                   Export: GPX  KML  GeoJSON
Annapurna circuit · 212 km   Profile  Edit  Hide  Remove   Save
Drive to Ilam · 418 km       Profile  Edit  Hide  Remove   Saved ✓

My saved routes
Langtang valley · 64 km                         Show   Delete
Signed out: "Sign in to keep routes on all your devices"
```

- **Save** stores the route. After that the row shows **Saved**; if the
  route is edited afterwards it shows **Save changes**.
- **My saved routes** lists saved routes that are not on the map right now.
  **Show** loads one onto the map and fits the view to it. **Delete** asks
  once, then removes it from the account.
- **Remove** keeps its meaning: take it off the map. A saved route stays saved.
- A link of the form `/map#r=<id>` loads that saved route for its owner
  (anyone else gets a "not found" notice and an ordinary map). `r` is read
  once on load and is not written back into the share link.
- Signed-out visitors see the one line with a link to sign in
  (`/login?next=/map`), and no Save buttons.

`Track` gains an optional `savedId`. The list of saved routes is fetched
once when the tools dock first opens for a signed-in member.

### Saved page (`/saved`)

A "Routes" section above the saved events and places: name, length, date
saved, and **View on map** (`/map#r=<id>`), **GPX**, **KML**, **Rename**,
**Delete**. Downloads are built in the browser with the existing `toGPX`
and `toKML`.

### Housekeeping

- `/saved` and `/api/routes` added to the private list in `robots.ts`.
- `CLAUDE.md`: table added to "in use"; a line on saved routes under Map.

## Testing

- Pure logic with vitest, written first: simplification to a point cap,
  geometry validation (too few, too many, out-of-range points), name rules.
- API ownership and limits: the local dev server fails non-GET API requests
  (see CLAUDE.md). The plan starts with a short, time-boxed look at that
  fault; if it cannot be fixed, writes are verified on the live site after
  deploy, by the owner or with an account the owner provides.
- Map and `/saved` checked in the browser at desktop and phone widths.

## Shipping

The migration must be applied to production D1 before or right after the
deploy. Remote database writes have been refused to the agent before, so the
owner may need to run:

```bash
npx wrangler d1 execute onnepal-db --remote --file drizzle/0022_saved_routes.sql
```

## Left to the builder

Exact wording of notices, the simplification tolerance steps, how the dock
rows wrap on phones, and whether rename on `/saved` is inline or a small
dialog.
