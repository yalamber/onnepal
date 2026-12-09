import { describe, test, expect, vi, afterEach } from 'vitest';
import { fetchDemRaster } from '@/lib/map/dem-raster';

afterEach(() => vi.unstubAllGlobals());

describe('fetchDemRaster', () => {
  test('gives up on a stalled tile instead of hanging the elevation profile', async () => {
    // Stand in for the 10 s timeout with one that fires at once.
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const c = new AbortController();
      setTimeout(() => c.abort(), 10);
      return c.signal;
    });
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) =>
      // Never answers; only an abort can end it.
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))));
    await expect(fetchDemRaster(12, 3018, 1719)).rejects.toThrow('aborted');
    expect(timeout).toHaveBeenCalledWith(10_000);
    timeout.mockRestore();
  });

  test('a failed tile can be requested again', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', async () => { calls++; return new Response('nope', { status: 404 }); });
    await expect(fetchDemRaster(12, 1, 1)).rejects.toThrow();
    await expect(fetchDemRaster(12, 1, 1)).rejects.toThrow();
    expect(calls).toBe(2);
  });
});
