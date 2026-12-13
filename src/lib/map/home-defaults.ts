/**
 * Layers the homepage map switches on for a visitor: once each. The map remembers a visitor's layers
 * between visits, so a layer added to the homepage later would never reach anyone who has been before.
 * Each layer here is offered one time (the keys offered are remembered beside the map's own state); after
 * that it is the visitor's to keep or turn off, and it stays off. A shared link that names its layers is
 * shown as sent, and offers nothing.
 */
import type { OverlayKey } from './hash';

/** The homepage's own layers, in the order offered. */
export const HOME_LAYERS: readonly OverlayKey[] = ['news'];

export const OFFERED_KEY = 'onnepal-map-offered';

/** The layers to start with, and the keys now offered. */
export function offerLayers(
  start: readonly OverlayKey[],
  offer: readonly OverlayKey[],
  offeredBefore: readonly string[],
  fromLink: boolean,
): { overlays: OverlayKey[]; offered: string[] } {
  if (fromLink) return { overlays: [...start], offered: [...offeredBefore] };
  const fresh = offer.filter((k) => !offeredBefore.includes(k));
  return { overlays: [...new Set([...start, ...fresh])], offered: [...new Set([...offeredBefore, ...fresh])] };
}

/** The offered keys as stored ("news,rain"), read defensively. */
export function readOffered(stored: string | null): string[] {
  return (stored ?? '').split(',').map((s) => s.trim()).filter((s) => /^[a-z]+$/.test(s));
}
