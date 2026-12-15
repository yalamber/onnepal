/**
 * Where to hang a popup below the spot it is for, when it would otherwise open upwards under
 * the row of layer buttons: straight below, or to one side when the spot is too near an edge
 * for the popup to be centred on it.
 */
export function popupAnchorBelow(x: number, mapWidth: number, popupWidth: number): 'top' | 'top-left' | 'top-right' {
  const half = popupWidth / 2;
  if (x < half) return 'top-left';
  if (x > mapWidth - half) return 'top-right';
  return 'top';
}
