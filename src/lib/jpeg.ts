/**
 * Just enough JPEG reading to check an upload: its size from the frame
 * header, and a copy that keeps only what draws the picture. The picture
 * data itself is not touched.
 */

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

interface Segment { marker: number; start: number; end: number }

/** The segments before the image data, and where the image data starts; null if this is not a whole JPEG header. */
function segments(b: Uint8Array): { list: Segment[]; scanStart: number } | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const list: Segment[] = [];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    let marker = b[i + 1];
    while (marker === 0xff && i + 2 < b.length) { i++; marker = b[i + 1]; } // fill bytes
    if (marker === 0xd9) return null; // end of image before any image data
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return null;
    if (marker === 0xda) return { list, scanStart: i };
    list.push({ marker, start: i, end: i + 2 + len });
    i += 2 + len;
  }
  return null;
}

export function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  const s = segments(b);
  if (!s) return null;
  const sof = s.list.find((g) => SOF.has(g.marker));
  if (!sof || sof.end - sof.start < 9) return null;
  const height = (b[sof.start + 5] << 8) | b[sof.start + 6];
  const width = (b[sof.start + 7] << 8) | b[sof.start + 8];
  return width > 0 && height > 0 ? { width, height } : null;
}

/** Which APP segments to keep, by what they start with; every other APP segment, and comments, are dropped. */
const KEEP_APP: Record<number, string> = { 0xe0: 'JFIF', 0xe2: 'ICC_PROFILE', 0xee: 'Adobe' };

function startsWith(b: Uint8Array, at: number, text: string): boolean {
  for (let k = 0; k < text.length; k++) if (b[at + k] !== text.charCodeAt(k)) return false;
  return true;
}

/**
 * A copy with only what draws the picture: the frame, tables and scans, a
 * JFIF header, a colour profile and the Adobe colour marker. Camera data
 * (Exif and XMP, where GPS positions are), IPTC, comments and every other
 * APP segment are dropped wherever they are, and nothing after the end of
 * the image is kept (phones put a second JPEG there, with its own camera
 * data). Null if this is not a JPEG that ends.
 */
export function stripJpegMetadata(b: Uint8Array): Uint8Array | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const parts: Array<[number, number]> = [[0, 2]];
  let dropped = false;
  let i = 2;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff) return null;
    let marker = b[i + 1];
    while (marker === 0xff && i + 2 < b.length) { i++; marker = b[i + 1]; } // fill bytes
    if (marker === 0xd9) { // end of image: stop, and drop whatever follows
      parts.push([i, i + 2]);
      if (i + 2 < b.length) dropped = true;
      if (!dropped) return b;
      const out = new Uint8Array(parts.reduce((n, [x, y]) => n + (y - x), 0));
      let at = 0;
      for (const [x, y] of parts) { out.set(b.subarray(x, y), at); at += y - x; }
      return out;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { parts.push([i, i + 2]); i += 2; continue; }
    if (i + 4 > b.length) return null;
    const len = (b[i + 2] << 8) | b[i + 3];
    const end = i + 2 + len;
    if (len < 2 || end > b.length) return null;
    const app = marker >= 0xe0 && marker <= 0xef;
    const keep = !(marker === 0xfe || (app && !(KEEP_APP[marker] && startsWith(b, i + 4, KEEP_APP[marker]))));
    if (keep) parts.push([i, end]); else dropped = true;
    i = end;
    if (marker === 0xda) {
      // The scan's data runs to the next marker that is not a stuffed 0xFF or a restart marker.
      let j = i;
      while (j + 1 < b.length) {
        if (b[j] === 0xff) {
          const n = b[j + 1];
          if (n === 0x00 || (n >= 0xd0 && n <= 0xd7)) { j += 2; continue; }
          if (n === 0xff) { j += 1; continue; }
          break;
        }
        j++;
      }
      parts.push([i, j]);
      i = j;
    }
  }
  return null; // never reached the end of the image
}
