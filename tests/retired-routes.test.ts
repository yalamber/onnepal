import { describe, test, expect } from 'vitest';
import { retiredRedirect } from '@/lib/retired-routes';

const r = (host: string, path: string) => retiredRedirect(host, path);

describe('retiredRedirect', () => {
  test('retired marketplace sections go to the homepage', () => {
    for (const p of ['/classifieds', '/classifieds/post/abc', '/jobs', '/jobs/123', '/lost-found', '/pros/x', '/discussions/1', '/directory', '/directory/restaurants', '/onboarding', '/create-business', '/site/momo-house']) {
      expect(r('onnepal.com', p), p).toBe('/');
    }
  });

  test('the old account settings address goes to the new one; the rest of the dashboard goes home', () => {
    expect(r('onnepal.com', '/dashboard/account')).toBe('/account');
    expect(r('onnepal.com', '/dashboard')).toBe('/');
    expect(r('onnepal.com', '/dashboard/products')).toBe('/');
  });

  test('kept pages are left alone, including ones that merely start with the same letters', () => {
    for (const p of ['/', '/map', '/data/fuel', '/events', '/places/1', '/voices/x', '/account', '/jobseekers', '/directory-of-embassies', '/prospectus', '/sitemap.xml', '/api/data/fuel']) {
      expect(r('onnepal.com', p), p).toBeNull();
    }
  });

  test('old business subdomains go to the main site', () => {
    expect(r('momo-house.onnepal.com', '/')).toBe('https://onnepal.com/');
    expect(r('momo-house.onnepal.com', '/menu')).toBe('https://onnepal.com/');
    expect(r('shop.localhost:5180', '/')).toBe('http://localhost:5180/');
  });

  test('the images host (R2: images and map tiles) is never redirected', () => {
    expect(r('images.onnepal.com', '/')).toBeNull();
    expect(r('images.onnepal.com', '/tiles/nepal-basemap.pmtiles')).toBeNull();
    expect(r('images.onnepal.com', '/uploads/a.jpg')).toBeNull();
  });

  test('www and the bare domain are not redirected; neither is a preview host', () => {
    expect(r('www.onnepal.com', '/map')).toBeNull();
    expect(r('onnepal.com', '/map')).toBeNull();
    expect(r('localhost:5180', '/map')).toBeNull();
    expect(r('abc123-onnepal.account.workers.dev', '/map')).toBeNull();
  });

  test('retired sections redirect on any host, without guessing a scheme', () => {
    expect(r('127.0.0.1:8787', '/jobs')).toBe('/');
    expect(r('', '/classifieds')).toBe('/');
    expect(r('www.onnepal.com', '/dashboard/account')).toBe('/account');
  });
});
