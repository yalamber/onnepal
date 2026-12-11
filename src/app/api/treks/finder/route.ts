import { TREKS, TREKS_BUILT } from '@/lib/treks';
import { finderItems } from '@/lib/treks/finder';

/**
 * The trek facts the map's "Find a trek" panel filters on: name, length,
 * highest point, provinces, where it is, and which lines draw it. Built
 * from the committed trek table, so it only changes with a deploy.
 */
export function GET() {
  return new Response(JSON.stringify({ built: TREKS_BUILT, treks: finderItems(TREKS) }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600, s-maxage=3600' },
  });
}
