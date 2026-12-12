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
    const fixed = all.filter((p) => !p.route.includes('[') && !PRIVATE.test(p.route) && p.route !== '/search');
    expect(fixed.length).toBeGreaterThan(30);
    expect(fixed.filter((p) => !listed.has(p.route)).map((p) => p.route)).toEqual([]);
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
