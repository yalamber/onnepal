import { cleanRouteName, parseRouteGeometry, MAX_SAVED_ROUTES } from '@/lib/map/saved-routes';
import { countRoutes, createRoute, listRoutes } from '@/lib/db/queries/saved-routes';
import { forMember, json, readBody, tooLarge } from '@/lib/helpers/routes-api';

/** The member's saved routes, newest first, without geometry. */
export async function GET() {
  return forMember(
    async ({ db, userId }) => json({ routes: await listRoutes(db, userId) }),
    () => json({ routes: [] }),
  );
}

/** Save a route: `{ name, geometry }` (encoded polyline, precision 5). */
export async function POST(request: Request) {
  return forMember(async ({ db, userId }) => {
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body) return json({ error: 'Send the route as JSON.' }, 400);
    const name = cleanRouteName(body.name);
    if (!name) return json({ error: 'Give the route a name of 1 to 80 characters.' }, 400);
    const geometry = parseRouteGeometry(body.geometry);
    if (!geometry.ok) return json({ error: geometry.error }, 400);

    if ((await countRoutes(db, userId)) >= MAX_SAVED_ROUTES) {
      return json({ error: `You can keep up to ${MAX_SAVED_ROUTES} routes. Delete one to save another.` }, 409);
    }
    const id = await createRoute(db, userId, {
      name,
      geometry: body.geometry as string,
      pointCount: geometry.points.length,
      lengthM: geometry.lengthM,
    });
    return json({ id }, 201);
  });
}
