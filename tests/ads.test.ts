import { describe, expect, it } from 'vitest';
import { adsAllowed } from '@/lib/ads';

describe('adsAllowed', () => {
  it('allows the public pages', () => {
    for (const p of ['/', '/map', '/data/forex', '/treks/everest-base-camp', '/city/doha', '/photos', '/events', '/places/12', '/voices', '/offices/kathmandu-kathmandu-mayor']) expect(adsAllowed(p)).toBe(true);
  });
  it('keeps ads off sign-in, account, admin, members’ forms and widgets', () => {
    for (const p of ['/login', '/login?next=/map', '/signup/', '/forgot-password', '/reset-password/abc', '/account', '/admin', '/admin/photos', '/saved', '/notifications', '/profile', '/photos/submit', '/treks/suggest', '/events/post/new', '/voices/post', '/city/doha/post', '/offices/kathmandu-kathmandu-mayor/suggest', '/embed/today', '/map-your-data', '/coordinates-to-places']) expect(adsAllowed(p)).toBe(false);
  });
  it('keeps ads off a map opened from a link that carries a table', () => {
    expect(adsAllowed('/map', '#map=7/28/84/0/0&data=abc')).toBe(false);
    expect(adsAllowed('/', '#data=abc')).toBe(false);
    expect(adsAllowed('/map', '#map=7/28/84/0/0&o=districts')).toBe(true);
  });
});
