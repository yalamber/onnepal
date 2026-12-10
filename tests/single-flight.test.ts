import { describe, test, expect } from 'vitest';
import { singleFlight } from '@/lib/single-flight';

describe('singleFlight', () => {
  test('a second call for the same id while the first is running is ignored', async () => {
    const run = singleFlight();
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const first = run('a', async () => { calls++; await gate; });
    const second = run('a', async () => { calls++; });
    expect(await second).toBe(false);
    release();
    expect(await first).toBe(true);
    expect(calls).toBe(1);
  });
  test('different ids run side by side, and an id can run again once it has finished', async () => {
    const run = singleFlight();
    let calls = 0;
    await Promise.all([run('a', async () => { calls++; }), run('b', async () => { calls++; })]);
    expect(await run('a', async () => { calls++; })).toBe(true);
    expect(calls).toBe(3);
  });
  test('an id is released even when its task throws', async () => {
    const run = singleFlight();
    await expect(run('a', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(await run('a', async () => {})).toBe(true);
  });
  test('reports when an id starts and stops', async () => {
    const seen: string[] = [];
    const run = singleFlight((ids) => seen.push(ids.join(',')));
    await run('a', async () => {});
    expect(seen).toEqual(['a', '']);
  });
});
