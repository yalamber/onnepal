import { describe, test, expect } from 'vitest';
import { staticSitemapPaths } from '@/lib/sitemap-paths';
import { FESTIVALS } from '@/lib/festivals';
import { ALL_CITIES } from '@/lib/nepal-cities';
import { TREKS } from '@/lib/treks';

describe('staticSitemapPaths', () => {
  const paths = staticSitemapPaths().map((p) => p.path);

  test('lists the homepage, the map and every dataset', () => {
    for (const p of ['/', '/map', '/data', '/data/gold', '/data/forex', '/data/fuel', '/data/vegetables', '/data/air', '/data/weather', '/data/earthquakes', '/data/fires', '/data/economy']) {
      expect(paths, p).toContain(p);
    }
  });
  test('lists a page for every festival and every city', () => {
    for (const f of FESTIVALS) expect(paths, f.slug).toContain(`/festival/${f.slug}`);
    for (const c of ALL_CITIES) expect(paths, c.slug).toContain(`/city/${c.slug}`);
  });
  test('lists the treks list and a page for every trek', () => {
    expect(paths).toContain('/treks');
    for (const t of TREKS) expect(paths, t.slug).toContain(`/treks/${t.slug}`);
  });
  test('lists the calendar, the converter and the months of the published year', () => {
    for (const p of ['/whats-on', '/sights', '/holidays', '/time', '/time/doha', '/time/sydney', '/calendar', '/date-converter', '/calendar/2083', '/calendar/2083/baisakh', '/calendar/2083/chaitra', '/calendar/2082/poush']) {
      expect(paths, p).toContain(p);
    }
  });
  test('leaves out sign-in pages and private pages', () => {
    for (const p of ['/login', '/signup', '/account', '/saved', '/admin', '/notifications']) expect(paths).not.toContain(p);
  });
  test('has no duplicates', () => expect(new Set(paths).size).toBe(paths.length));
});
