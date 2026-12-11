/** "trek:<slug>" → "/treks/<slug>", "city:<slug>" → "/city/<slug>". Light enough for the browser. */
export function placeHrefFromParts(place: string | null): string | null {
  const m = place ? /^(trek|city):([a-z0-9-]+)$/.exec(place) : null;
  if (!m) return null;
  return m[1] === 'trek' ? `/treks/${m[2]}` : `/city/${m[2]}`;
}
