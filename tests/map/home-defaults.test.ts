import { describe, it, expect } from 'vitest';
import { HOME_LAYERS, offerLayers, readOffered } from '@/lib/map/home-defaults';

describe('layers the homepage offers once', () => {
  it('switches News on for a new visitor and for one who has been before, once', () => {
    expect(offerLayers(['provinces'], ['news'], [], false)).toEqual({ overlays: ['provinces', 'news'], offered: ['news'] });
    expect(offerLayers(['provinces', 'treks'], ['news'], [], false).overlays).toEqual(['provinces', 'treks', 'news']);
  });

  it('leaves it off once offered: turning it off sticks', () => {
    expect(offerLayers(['provinces'], ['news'], ['news'], false)).toEqual({ overlays: ['provinces'], offered: ['news'] });
  });

  it('shows a shared link as sent, offering nothing', () => {
    expect(offerLayers(['quakes'], ['news'], [], true)).toEqual({ overlays: ['quakes'], offered: [] });
  });

  it('reads what was stored defensively', () => {
    expect(readOffered('news, rain')).toEqual(['news', 'rain']);
    expect(readOffered(null)).toEqual([]);
    expect(readOffered('<script>,news')).toEqual(['news']);
  });

  it('the homepage offers News', () => {
    expect(HOME_LAYERS).toContain('news');
  });
});
