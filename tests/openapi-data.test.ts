import { describe, test, expect } from 'vitest';
import { GET } from '@/app/openapi.json/route';

describe('openapi.json', () => {
  test('documents the open-data endpoints and positioning', async () => {
    const res = await GET();
    const spec = (await res.json()) as { info: { description: string }; paths: Record<string, unknown> };
    expect(Object.keys(spec.paths)).toEqual(expect.arrayContaining(['/api/data/{dataset}', '/api/nepal-now']));
    expect(spec.info.description).toMatch(/open data/i);
  });
});
