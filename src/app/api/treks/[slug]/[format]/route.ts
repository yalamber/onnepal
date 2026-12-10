import { getAssets } from '@/lib/cloudflare';
import { decodePolyline } from '@/lib/map/hash';
import { trekBySlug } from '@/lib/treks';
import { trekGpx, trekKml } from '@/lib/treks/files';
import type { TrekGeometry } from '@/lib/treks/types';

const notFound = () =>
  new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });

const TYPES = { gpx: 'application/gpx+xml', kml: 'application/vnd.google-earth.kml+xml' } as const;

/**
 * A trek as a GPX or KML file (public address: /treks/<slug>.gpx|kml, see
 * middleware). The slug is looked up in the index first, so only known
 * geometry files are ever read.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string; format: string }> }) {
  const { slug, format } = await params;
  const trek = trekBySlug(slug);
  if (!trek || (format !== 'gpx' && format !== 'kml')) return notFound();

  try {
    const file = new URL(`/map-assets/treks/${trek.slug}.json`, request.url);
    // Production reads the file through the assets binding (wrangler.jsonc).
    // Only the local dev server, which serves public/ itself, is asked over HTTP.
    const assets = getAssets();
    let res = assets ? await assets.fetch(new Request(file)) : null;
    if ((!res || !res.ok) && ['localhost', '127.0.0.1', '[::1]'].includes(file.hostname)) res = await fetch(file);
    if (!res || !res.ok) {
      console.error('Trek file: geometry unavailable', trek.slug, assets ? `assets ${res?.status}` : 'no assets binding');
      return new Response(JSON.stringify({ error: 'The file is not available right now. Try again.' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    }
    const geometry = (await res.json()) as TrekGeometry;
    const sections = geometry.sections.map((s) => decodePolyline(s)).filter((s) => s.length >= 2);
    if (sections.length === 0) return notFound();

    return new Response(format === 'gpx' ? trekGpx(trek, sections) : trekKml(trek, sections), {
      headers: {
        'Content-Type': `${TYPES[format]}; charset=utf-8`,
        'Content-Disposition': `attachment; filename="${trek.slug}.${format}"`,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (error) {
    console.error('Trek file error:', error);
    return new Response(JSON.stringify({ error: 'Could not build the file. Try again.' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
