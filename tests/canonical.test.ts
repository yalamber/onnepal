import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A page's canonical address tells search engines which address is the page.
 * Set once in the site's frame, it is inherited by every page that sets
 * none, and all of them then claim to be the homepage: that was live for
 * months. So the frame sets none, and every page that describes itself to
 * search engines names its own address.
 */
const APP = join(__dirname, '..', 'src', 'app');

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pages(path);
    return name === 'page.tsx' ? [path] : [];
  });
}

/** "/data/forex" for src/app/data/forex/page.tsx; route groups such as (auth) are not part of the address. */
const route = (file: string) => `/${file.slice(APP.length + 1).replace(/\/?page\.tsx$/, '').split('/').filter((s) => s && !/^\(.*\)$/.test(s)).join('/')}`.replace(/\/$/, '') || '/';

describe('canonical addresses', () => {
  const all = pages(APP).map((file) => ({ file, route: route(file), text: readFileSync(file, 'utf8') }));

  test('the site\'s frame sets none, so no page inherits another page\'s address', () => {
    const layout = readFileSync(join(APP, 'layout.tsx'), 'utf8');
    expect(layout).not.toMatch(/canonical\s*:/);
    // The same goes for what a shared link reports: no title, description or address in the frame.
    const shared = /openGraph: \{([^}]*)\}/.exec(layout)?.[1] ?? '';
    expect(shared).toMatch(/siteName/);
    expect(shared).not.toMatch(/\b(title|description|url)\s*:/);
    const twitter = /twitter: \{([^}]*)\}/.exec(layout)?.[1] ?? '';
    expect(twitter).not.toMatch(/\b(title|description)\s*:/);
  });

  test('the homepage names itself', () => {
    const home = all.find((p) => p.route === '/')!;
    expect(home.text).toMatch(/canonical: 'https:\/\/onnepal\.com'/);
  });

  test('every page that describes itself to search engines names its own address, or asks not to be listed', () => {
    const described = all.filter((p) => /export const metadata\b|generateMetadata/.test(p.text));
    expect(described.length).toBeGreaterThan(40);
    for (const p of described) {
      const ok = /canonical/.test(p.text) || /index: false/.test(p.text);
      expect(ok, `${p.route} sets metadata but no canonical address`).toBe(true);
    }
  });

  test('a page with a fixed address names exactly that address', () => {
    for (const p of all.filter((x) => !x.route.includes('['))) {
      const written = [...p.text.matchAll(/canonical: '([^']+)'/g)].map((m) => m[1]);
      for (const address of written) {
        expect(address, p.route).toBe(`https://onnepal.com${p.route === '/' ? '' : p.route}`);
      }
    }
  });
});
