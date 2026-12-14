import { describe, expect, it } from 'vitest';
import { adsAllowed } from '@/lib/ads';

describe('adsAllowed', () => {
  it('allows the public pages', () => {
    for (const p of ['/', '/map', '/data/forex', '/treks/everest-base-camp', '/city/doha', '/photos', '/events', '/places/12', '/voices']) expect(adsAllowed(p)).toBe(true);
  });
  it('keeps ads off sign-in, account, admin, members’ forms and widgets', () => {
    for (const p of ['/login', '/login?next=/map', '/signup/', '/forgot-password', '/reset-password/abc', '/account', '/admin', '/admin/photos', '/saved', '/notifications', '/profile', '/photos/submit', '/treks/suggest', '/events/post/new', '/voices/post', '/city/doha/post', '/embed/today']) expect(adsAllowed(p)).toBe(false);
  });
});
