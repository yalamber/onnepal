import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { decodePolyline } from '@/lib/map/hash';
import { getApprovedTrek, sharedTreksMissing } from '@/lib/db/queries/shared-treks';
import { sharedTrekGpx, sharedTrekKml } from '@/lib/treks/shared';

const notFound = () =>
  new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });

const TYPES = { gpx: 'application/gpx+xml', kml: 'application/vnd.google-earth.kml+xml' } as const;

/** An approved member-shared trek as a file (public address: /treks/shared/<slug>.gpx|kml, see middleware). */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string; format: string }> }) {
  const { slug, format } = await params;
  if (format !== 'gpx' && format !== 'kml') return notFound();
  try {
    const trek = await getApprovedTrek(getDb(getD1Database()), slug);
    if (!trek) return notFound();
    const points = decodePolyline(trek.geometry);
    if (points.length < 2) return notFound();
    const info = { slug: trek.slug, name: trek.name, lengthKm: Math.round(trek.lengthM / 100) / 10, by: trek.by };
    return new Response(format === 'gpx' ? sharedTrekGpx(info, points) : sharedTrekKml(info, points), {
      headers: {
        'Content-Type': `${TYPES[format]}; charset=utf-8`,
        'Content-Disposition': `attachment; filename="${trek.slug}.${format}"`,
        // Short: a withdrawn or taken-down trek should stop downloading soon.
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (error) {
    if (sharedTreksMissing(error)) return notFound();
    console.error('Shared trek file error:', error);
    return new Response(JSON.stringify({ error: 'Could not build the file. Try again.' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
