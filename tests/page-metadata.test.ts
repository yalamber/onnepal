import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { staticSitemapPaths } from '@/lib/sitemap-paths';

const APP = join(__dirname, '..', 'src', 'app');

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pages(path);
    return name === 'page.tsx' ? [path] : [];
  });
}
const route = (file: string) => `/${file.slice(APP.length + 1).replace(/\/?page\.tsx$/, '').split('/').filter((s) => s && !/^\(.*\)$/.test(s)).join('/')}`.replace(/\/$/, '') || '/';
const all = pages(APP).map((file) => ({ route: route(file), text: readFileSync(file, 'utf8') }));

describe('page titles', () => {
  test('no title names the site itself: the frame adds "| OnNepal" to every one', () => {
    const doubled: string[] = [];
    for (const p of all) {
      // Titles set for the tab. A shared link's own title (openGraph, twitter) is not given the suffix, so it may name the site.
      const tab = p.text.replace(/(openGraph|twitter): \{[\s\S]*?\n\s*\},?/g, '').replace(/(openGraph|twitter): \{[^\n]*\},?/g, '');
      const titles = [...tab.matchAll(/\btitle: (['"`])(.*?)\1/g)].map((m) => m[2]);
      for (const t of titles) if (/OnNepal\s*$/.test(t)) doubled.push(`${p.route}: ${t}`);
    }
    expect(doubled).toEqual([]);
  });
});

describe('the sitemap', () => {
  const listed = new Set(staticSitemapPaths().map((p) => p.path));
  /** Pages a search engine has no business with: signed-in, posting forms, admin; and the catch-all. */
  const PRIVATE = /^\/(login|signup|forgot-password|account|admin|saved|notifications)(\/|$)|\/post\/new$|^\/photos\/submit$|^\/treks\/suggest$/;

  test('every public page with a fixed address is in it', () => {
    // The search box is a tool for the reader, not a page to be found.
    // Pages kept out of search (NOT_LISTED in src/lib/not-listed.ts) are kept out of it too.
    const fixed = all.filter((p) => !p.route.includes('[') && !PRIVATE.test(p.route) && p.route !== '/search' && !/robots: NOT_LISTED/.test(p.text));
    expect(fixed.length).toBeGreaterThan(30);
    expect(fixed.filter((p) => !listed.has(p.route)).map((p) => p.route)).toEqual([]);
  });
  test('no page kept out of search is in it, and those pages show no ads', async () => {
    const { NOT_LISTED_PATHS } = await import('@/lib/not-listed');
    const { adsAllowed } = await import('@/lib/ads');
    for (const path of listed) expect(NOT_LISTED_PATHS.some((re) => re.test(path)), path).toBe(false);
    for (const path of ['/news', '/candidates/balendra-shah-h339653', '/offices/house-jhapa-5', '/elections/house-2026/jhapa-5', '/elections/local-2022/kaski-pokhara', '/elections/provincial-2022/dhading-1b']) {
      expect(adsAllowed(path), path).toBe(false);
    }
    // The overviews and lists stay listed, with ads.
    for (const path of ['/elections', '/elections/house-2026', '/elections/house-2026/members', '/elections/local-2022/mayors-and-chairs', '/elections/provincial-2022', '/offices', '/contact']) {
      expect(listed.has(path), path).toBe(true);
      expect(adsAllowed(path), path).toBe(true);
    }
    // Every page that marks itself so is one the ad rule matches.
    for (const p of all.filter((x) => /robots: NOT_LISTED/.test(x.text))) {
      const sample = p.route.replace(/\[[^\]]+\]/g, 'x-1');
      expect(NOT_LISTED_PATHS.some((re) => re.test(sample)), p.route).toBe(true);
    }
  });
  test('nothing private is in it, and no address twice', () => {
    const paths = staticSitemapPaths().map((p) => p.path);
    for (const path of paths) expect(PRIVATE.test(path), path).toBe(false);
    expect(new Set(paths).size).toBe(paths.length);
  });
  test('a private page asks not to be listed, or says nothing about itself', () => {
    for (const p of all.filter((x) => PRIVATE.test(x.route))) {
      const describes = /export const metadata\b|generateMetadata/.test(p.text);
      if (describes) expect(/index: false/.test(p.text), `${p.route} is private but can be listed`).toBe(true);
    }
  });
});
