import { describe, test, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { handleTileRequest, resetTileArchives, type BucketLike } from '@/lib/map/tile-server';

const bytes = readFileSync(new URL('../fixtures/tiny.pmtiles', import.meta.url));

/** An R2-like bucket holding tests/fixtures/tiny.pmtiles at tiles/tiny.pmtiles. */
function fakeBucket() {
  const keys: string[] = [];
  const bucket: BucketLike = {
    async get(key, opts) {
      keys.push(key);
      if (key !== 'tiles/tiny.pmtiles') return null;
      const start = opts?.range?.offset ?? 0;
      const end = opts?.range ? start + opts.range.length : bytes.length;
      const slice = bytes.subarray(start, Math.min(end, bytes.length));
      return {
        httpEtag: '"v1"',
        arrayBuffer: async () => slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength) as ArrayBuffer,
      };
    },
  };
  return { bucket, keys };
}

const get = (path: string, init?: RequestInit) => new Request(`https://onnepal.com${path}`, init);

beforeEach(() => resetTileArchives());

describe('handleTileRequest', () => {
  test('ignores non-tile paths', async () => {
    const { bucket, keys } = fakeBucket();
    expect(await handleTileRequest(get('/api/data/fuel'), bucket)).toBeNull();
    expect(await handleTileRequest(get('/tilesets'), bucket)).toBeNull();
    expect(keys).toEqual([]);
  });

  test('serves a tile with long-lived caching', async () => {
    const { bucket } = fakeBucket();
    const res = (await handleTileRequest(get('/tiles/tiny/2/2/1.mvt'), bucket))!;
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/x-protobuf');
    expect(res.headers.get('cache-control')).toContain('immutable');
    const body = new Uint8Array(await res.arrayBuffer());
    expect(body.byteLength).toBeGreaterThan(10);
    // Raw vector tile, not gzip (0x1f 0x8b): a layer starts with tag 0x1a.
    expect(body[0]).toBe(0x1a);
    expect(new TextDecoder().decode(body)).toContain('Kathmandu');
  });

  test('an empty tile inside the archive range is 204', async () => {
    const { bucket } = fakeBucket();
    const res = (await handleTileRequest(get('/tiles/tiny/2/0/0.mvt'), bucket))!;
    expect(res.status).toBe(204);
  });

  test('TileJSON points back at this route', async () => {
    const { bucket } = fakeBucket();
    const res = (await handleTileRequest(get('/tiles/tiny/tilejson.json'), bucket))!;
    expect(res.status).toBe(200);
    const tj = (await res.json()) as { tiles: string[]; maxzoom: number; vector_layers: Array<{ id: string }> };
    expect(tj.tiles).toEqual(['https://onnepal.com/tiles/tiny/{z}/{x}/{y}.mvt']);
    expect(tj.maxzoom).toBe(2);
    expect(tj.vector_layers.map((l) => l.id)).toEqual(['places']);
  });

  test('unknown archive is 404', async () => {
    const { bucket } = fakeBucket();
    expect((await handleTileRequest(get('/tiles/missing/0/0/0.mvt'), bucket))!.status).toBe(404);
    expect((await handleTileRequest(get('/tiles/missing/tilejson.json'), bucket))!.status).toBe(404);
  });

  test('bad coordinates and traversal never reach keys outside tiles/', async () => {
    const { bucket, keys } = fakeBucket();
    const bad = [
      '/tiles/../uploads/0/0/0.mvt',
      '/tiles/%2e%2e%2fuploads/0/0/0.mvt',
      '/tiles/tiny/30/0/0.mvt',
      '/tiles/tiny/2/4/0.mvt',
      '/tiles/tiny/2/0/-1.mvt',
      '/tiles/tiny/a/b/c.mvt',
      '/tiles/tiny/1.5/0/0.mvt',
      '/tiles/TINY/0/0/0.mvt',
      '/tiles/tiny/0/0/0.png',
      '/tiles/tiny',
      '/tiles/',
    ];
    for (const path of bad) {
      const res = await handleTileRequest(get(path), bucket);
      // `new URL` normalises "/tiles/../uploads" to "/uploads": then it's simply not ours.
      if (res) expect([400, 404], path).toContain(res.status);
    }
    expect(keys.filter((k) => !/^tiles\/[a-z0-9-]+\.pmtiles$/.test(k))).toEqual([]);
  });

  test('only GET and HEAD', async () => {
    const { bucket } = fakeBucket();
    expect((await handleTileRequest(get('/tiles/tiny/0/0/0.mvt', { method: 'POST' }), bucket))!.status).toBe(405);
  });

  test('uses the edge cache: the second request for a tile does not touch the bucket', async () => {
    const { bucket, keys } = fakeBucket();
    const store = new Map<string, Response>();
    const cache = {
      match: async (r: Request) => store.get(r.url)?.clone(),
      put: async (r: Request, res: Response) => { store.set(r.url, res); },
    } as unknown as Cache;
    const first = (await handleTileRequest(get('/tiles/tiny/2/2/1.mvt'), bucket, cache))!;
    await first.arrayBuffer();
    const reads = keys.length;
    expect(reads).toBeGreaterThan(0);
    const second = (await handleTileRequest(get('/tiles/tiny/2/2/1.mvt'), bucket, cache))!;
    expect(second.status).toBe(200);
    expect(keys.length).toBe(reads);
  });
});
