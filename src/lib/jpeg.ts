/**
 * Just enough JPEG reading to check an upload: its size from the frame
 * header, and a copy without the segments that carry camera data (Exif and
 * XMP in APP1, IPTC in APP13, comments). The picture data is not touched.
 */

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
/** Segments dropped by stripJpegMetadata. */
const METADATA = new Set([0xe1, 0xed, 0xfe]);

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

/** A copy without camera data and comments; the same bytes when there are none; null if not a JPEG. */
export function stripJpegMetadata(b: Uint8Array): Uint8Array | null {
  const s = segments(b);
  if (!s) return null;
  const drop = s.list.filter((g) => METADATA.has(g.marker));
  if (drop.length === 0) return b;
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  for (const g of s.list) if (!METADATA.has(g.marker)) parts.push(b.subarray(g.start, g.end));
  parts.push(b.subarray(s.scanStart));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
