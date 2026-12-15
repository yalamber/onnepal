import { describe, expect, it } from 'vitest';
import { popupAnchorBelow } from '@/lib/map/popup-anchor';

describe('popupAnchorBelow', () => {
  it('hangs the popup straight below a spot with room on both sides', () => {
    expect(popupAnchorBelow(500, 1000, 280)).toBe('top');
  });
  it('moves it to the side near an edge', () => {
    expect(popupAnchorBelow(100, 1000, 280)).toBe('top-left');
    expect(popupAnchorBelow(900, 1000, 280)).toBe('top-right');
  });
});
