/**
 * Photos on trek and city pages come from Wikimedia Commons, which records
 * who took each one and under what licence. These are the rules for which
 * files we take and how they are credited. The photos themselves are
 * chosen by hand (`scripts/photos/picks.json`) and listed in
 * `src/lib/photos/index.json`.
 */

/** What the Commons API says about a file. */
export interface CommonsMeta {
  /** "File:Name.jpg" */
  title: string;
  mime: string;
  width: number;
  height: number;
  /** LicenseShortName, e.g. "CC BY-SA 4.0" */
  licence: string;
  licenceUrl: string;
  /** Artist, as HTML */
  artistHtml: string;
  objectName: string;
  /** e.g. "personality", "trademarked" */
  restrictions: string;
}

/** A photo as the site shows it. */
export interface Photo {
  /** Our copy: R2 key without size or extension; see `photoUrl`. */
  key: string;
  /** Width and height of the large copy. */
  w: number;
  h: number;
  caption: string;
  author: string;
  licence: string;
  licenceUrl: string;
  /** The file's page on Wikimedia Commons. */
  source: string;
}

/**
 * Licences that let anyone reuse a photo, with credit where it is asked
 * for: Creative Commons Attribution and Attribution-ShareAlike, CC0 and
 * the public domain. Not GFDL (wants the whole licence text reprinted),
 * nothing "non-commercial" or "no derivatives".
 */
export function allowedLicence(short: string): boolean {
  const s = short.trim();
  if (/\b(NC|ND)\b/i.test(s)) return false;
  return /^(CC0\b|Public domain$|PDM$|CC BY(-SA)? \d\.\d)/i.test(s);
}

const needsCredit = (licence: string) => /^CC BY/i.test(licence.trim());

/** The photographer's name out of the Commons "Artist" field; '' when there is none. */
export function cleanAuthor(html: string | undefined): string {
  if (!html) return '';
  const text = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim();
  if (!text || /^(unknown( author)?|anonymous|n\/?a|see below)\.?$/i.test(text)) return '';
  return text.length > 80 ? `${text.slice(0, 79).trim()}…` : text;
}

/** Whether a Commons file is one we would put at the top of a page. */
export function usablePhoto(m: CommonsMeta): boolean {
  if (m.mime !== 'image/jpeg') return false;
  if (!allowedLicence(m.licence)) return false;
  if (needsCredit(m.licence) && !cleanAuthor(m.artistHtml)) return false;
  if (m.restrictions.trim()) return false;
  // Collages have many photographers behind one file; maps and diagrams are not photos.
  if (/montage|collage|\bmap\b|\bkarte\b|diagram|\blogo\b|\bflag\b|locator/i.test(m.title)) return false;
  if (m.width < 1600) return false;
  const aspect = m.width / m.height;
  return aspect >= 1.2 && aspect <= 2.4;
}

/** A caption from the file's own title, unless that is a camera's file name. */
export function cleanCaption(title: string, fallback: string): string {
  const t = title.replace(/^File:/i, '').replace(/\.(jpe?g|png|tiff?)$/i, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const letters = t.replace(/[^\p{L}]/gu, '');
  const camera = /^(dsc|dscn|dscf|img|imgp|pict|p|sam|gopr|mvi|pano|photo|image|picture)?[\s\-_]*\d[\d\s\-_.()]*$/i.test(t);
  if (camera || letters.length < 6 || t.split(' ').length < 2) return fallback;
  return t.length > 110 ? `${t.slice(0, 109).trim()}…` : t;
}

/** The credit line under a photo. */
export function photoCredit(photo: { author: string; licence: string }): string {
  const licence = /^public domain$|^PDM$/i.test(photo.licence.trim()) ? 'public domain' : photo.licence.trim();
  return `Photo: ${[photo.author, licence].filter(Boolean).join(', ')}, via Wikimedia Commons`;
}

/** Our copy of a photo at a width we keep (800 or 1600). */
export function photoUrl(key: string, width: 800 | 1600): string {
  return `https://images.onnepal.com/${key}-${width}.jpg`;
}

/** The file's page on Wikimedia Commons, where the original and its full details are. */
export function commonsPage(title: string): string {
  return `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_')).replace(/%3A/g, ':').replace(/%2C/g, ',')}`;
}

type LngLat = [number, number];

/** Metres from a point to the nearest part of a line (flat-earth maths, fine over a few kilometres). */
export function distanceToLineMeters(p: LngLat, line: LngLat[]): number {
  if (line.length === 0) return Infinity;
  const kx = 111_320 * Math.cos((p[1] * Math.PI) / 180);
  const ky = 110_574;
  const xy = (q: LngLat): [number, number] => [(q[0] - p[0]) * kx, (q[1] - p[1]) * ky];
  let best = Infinity;
  let a = xy(line[0]);
  if (line.length === 1) return Math.hypot(a[0], a[1]);
  for (let i = 1; i < line.length; i++) {
    const b = xy(line[i]);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / len2));
    const d = Math.hypot(a[0] + t * dx, a[1] + t * dy);
    if (d < best) best = d;
    a = b;
  }
  return best;
}
