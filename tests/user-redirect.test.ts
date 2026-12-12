import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { userRedirectTarget } from '@/lib/user-redirect';

describe('old /user/<id> addresses', () => {
  test('go to the member\'s profile when they have a username', () => {
    expect(userRedirectTarget({ username: 'sagar' })).toBe('/profile/sagar');
    expect(userRedirectTarget({ username: 'a b/c' })).toBe('/profile/a%20b%2Fc');
  });
  test('go to the homepage when there is no member, or no username', () => {
    expect(userRedirectTarget(null)).toBe('/');
    expect(userRedirectTarget(undefined)).toBe('/');
    expect(userRedirectTarget({ username: null })).toBe('/');
    expect(userRedirectTarget({ username: '  ' })).toBe('/');
    expect(userRedirectTarget({})).toBe('/');
  });
  test('the page redirects outside its try: a redirect is thrown, and a catch would swallow it', () => {
    const page = readFileSync(join(__dirname, '..', 'src', 'app', 'user', '[id]', 'page.tsx'), 'utf8');
    const tried = /try \{([\s\S]*?)\} catch/.exec(page)?.[1] ?? '';
    expect(tried).not.toMatch(/redirect\(/);
    expect(page).toMatch(/redirect\(target\)/);
  });
});
