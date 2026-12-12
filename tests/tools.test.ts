import { describe, expect, test } from 'vitest';
import { TOOLS } from '@/lib/tools';
import { staticSitemapPaths } from '@/lib/sitemap-paths';

describe('the list of tools', () => {
  test('each is a page the site has, named once', () => {
    const paths = new Set(staticSitemapPaths().map((p) => p.path));
    for (const t of TOOLS) {
      expect(paths.has(t.href.split('#')[0]), t.href).toBe(true);
      expect(t.title.length).toBeGreaterThan(3);
      expect(t.blurb.endsWith('.')).toBe(true);
    }
    expect(new Set(TOOLS.map((t) => t.href)).size).toBe(TOOLS.length);
    expect(new Set(TOOLS.map((t) => t.title)).size).toBe(TOOLS.length);
  });
});
