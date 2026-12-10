import { cleanRouteName, parseRouteGeometry } from '@/lib/map/saved-routes';
import { deleteRoute, getRoute, updateRoute } from '@/lib/db/queries/saved-routes';
import { forMember, json, readBody, tooLarge } from '@/lib/helpers/routes-api';

type Ctx = { params: Promise<{ id: string }> };

// A route that belongs to someone else answers exactly like one that does
// not exist.
const notFound = () => json({ error: 'Not found' }, 404);

/** One of the member's routes, with its geometry. */
export async function GET(_: Request, { params }: Ctx) {
  const { id } = await params;
  return forMember(async ({ db, userId }) => {
    const route = await getRoute(db, userId, id);
    return route ? json({ route }) : notFound();
  }, notFound);
}

/** Rename a route and/or replace its line: `{ name?, geometry? }`. */
export async function PATCH(request: Request, { params }: Ctx) {
  const { id } = await params;
  return forMember(async ({ db, userId }) => {
    const body = await readBody(request);
    if (body === 'too-large') return tooLarge();
    if (!body) return json({ error: 'Send the change as JSON.' }, 400);
    const patch: { name?: string; geometry?: string; pointCount?: number; lengthM?: number } = {};
    if (body.name !== undefined) {
      const name = cleanRouteName(body.name);
      if (!name) return json({ error: 'Give the route a name of 1 to 80 characters.' }, 400);
      patch.name = name;
    }
    if (body.geometry !== undefined) {
      const geometry = parseRouteGeometry(body.geometry);
      if (!geometry.ok) return json({ error: geometry.error }, 400);
      patch.geometry = body.geometry as string;
      patch.pointCount = geometry.points.length;
      patch.lengthM = geometry.lengthM;
    }
    if (patch.name === undefined && patch.geometry === undefined) return json({ error: 'Nothing to change.' }, 400);
    return (await updateRoute(db, userId, id, patch)) ? json({ ok: true }) : notFound();
  });
}

export async function DELETE(_: Request, { params }: Ctx) {
  const { id } = await params;
  return forMember(async ({ db, userId }) => ((await deleteRoute(db, userId, id)) ? json({ ok: true }) : notFound()));
}
