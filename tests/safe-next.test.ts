import { describe, test, expect } from 'vitest';
import { safeNextPath } from '@/lib/helpers/safe-next';

describe('safeNextPath', () => {
  test('keeps a path on this site, with its query and hash', () => {
    expect(safeNextPath('/map#map=7/28/84/0/0&t=abc')).toBe('/map#map=7/28/84/0/0&t=abc');
    expect(safeNextPath('/notifications?x=1')).toBe('/notifications?x=1');
  });
  test('falls back to the homepage for anything that could leave the site', () => {
    for (const bad of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'map', 'javascript:alert(1)', '/ok\nSet-Cookie: x']) {
      expect(safeNextPath(bad), String(bad)).toBe('/');
    }
  });
  test('does not send people back to the sign-in pages', () => {
    expect(safeNextPath('/login')).toBe('/');
    expect(safeNextPath('/signup?next=/map')).toBe('/');
  });
});
