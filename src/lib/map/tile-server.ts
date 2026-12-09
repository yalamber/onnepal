/**
 * Serves vector tiles out of PMTiles archives in R2:
 *   /tiles/<name>/<z>/<x>/<y>.mvt     one tile
 *   /tiles/<name>/tilejson.json       TileJSON for MapLibre
 *
 * Each tile is stored in the edge cache under its URL, so a tile is read from
 * R2 once and then served from the edge. Archive names are versioned
 * (see manifest.ts), which is what makes `immutable` safe.
 */
import { PMTiles, type RangeResponse, type Source } from 'pmtiles';

export interface BucketLike {
  get(
    key: string,
    opts?: { range?: { offset: number; length: number } },
  ): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpEtag?: string } | null>;
}

const NAME = /^[a-z0-9-]{1,64}$/;
const INT = /^\d{1,7}$/;
const IMMUTABLE = 'public, max-age=31536000, immutable';

class ArchiveMissing extends Error {}

class R2Source implements Source {
  constructor(private bucket: BucketLike, private name: string) {}

  getKey(): string {
    return this.name;
  }

  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const obj = await this.bucket.get(`tiles/${this.name}.pmtiles`, { range: { offset, length } });
    if (!obj) throw new ArchiveMissing(this.name);
    return { data: await obj.arrayBuffer(), etag: obj.httpEtag };
  }
}

// One PMTiles reader per archive per isolate: it keeps the header and
// directories in memory, so most tiles cost a single ranged R2 read.
let archives = new Map<string, PMTiles>();

/** Test hook: forget cached archive readers. */
export function resetTileArchives(): void {
  archives = new Map();
}

function archiveFor(bucket: BucketLike, name: string): PMTiles {
  let a = archives.get(name);
  if (!a) {
    a = new PMTiles(new R2Source(bucket, name));
    archives.set(name, a);
  }
  return a;
}

const text = (status: number, body: string) => new Response(body, { status, headers: { 'Content-Type': 'text/plain' } });

/**
 * Handle a /tiles/ request, or return null if the path isn't ours.
 * `cache` is the edge cache (caches.default in the worker).
 */
export async function handleTileRequest(
  req: Request,
  bucket: BucketLike,
  cache?: Cache,
  waitUntil?: (p: Promise<unknown>) => void,
): Promise<Response | null> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/tiles/')) return null;
  if (req.method !== 'GET' && req.method !== 'HEAD') return text(405, 'Method not allowed');

  const parts = url.pathname.slice('/tiles/'.length).split('/');
  const name = parts[0];
  if (!NAME.test(name)) return text(400, 'Bad archive name');

  const isTileJson = parts.length === 2 && parts[1] === 'tilejson.json';
  let z = 0, x = 0, y = 0;
  if (!isTileJson) {
    const m = parts.length === 4 ? /^(\d{1,7})\.mvt$/.exec(parts[3]) : null;
    if (!m || !INT.test(parts[1]) || !INT.test(parts[2])) return text(400, 'Bad tile path');
    z = Number(parts[1]);
    x = Number(parts[2]);
    y = Number(m[1]);
    if (z > 22 || x >= 2 ** z || y >= 2 ** z) return text(400, 'Tile out of range');
  }

  const cacheKey = new Request(url.origin + url.pathname, { method: 'GET' });
  const hit = await cache?.match(cacheKey);
  if (hit) return hit;

  const archive = archiveFor(bucket, name);
  try {
    let res: Response;
    if (isTileJson) {
      const tj = await archive.getTileJson(`${url.origin}/tiles/${name}`);
      res = new Response(JSON.stringify(tj), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': IMMUTABLE },
      });
    } else {
      const tile = await archive.getZxy(z, x, y);
      if (!tile) {
        // Not cached: a 204 is cheap to produce (directory lookup only).
        return new Response(null, { status: 204, headers: { 'Cache-Control': 'public, max-age=86400' } });
      }
      // pmtiles hands back the decompressed tile; the edge compresses in transit.
      res = new Response(tile.data, {
        headers: { 'Content-Type': 'application/x-protobuf', 'Cache-Control': IMMUTABLE },
      });
    }
    if (cache) {
      const put = cache.put(cacheKey, res.clone()).catch((err) => console.error('[tiles] cache put failed', err));
      if (waitUntil) waitUntil(put);
      else await put;
    }
    return res;
  } catch (err) {
    if (err instanceof ArchiveMissing) {
      archives.delete(name); // it may be uploaded later
      return text(404, 'No such tile archive');
    }
    console.error('[tiles] failed', name, err);
    archives.delete(name);
    return text(502, 'Tile archive unavailable');
  }
}
