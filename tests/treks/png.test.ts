import { describe, test, expect } from 'vitest';
import { deflateSync } from 'node:zlib';
import { decodePng } from '@/lib/treks/png';

// --- a tiny PNG writer for the fixtures -------------------------------------
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Uint8Array) => {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set([...type].map((ch) => ch.charCodeAt(0)), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
};
/** `rows` are raw scanlines, each starting with its filter byte. */
function png(width: number, height: number, colourType: 2 | 6, rows: number[][], interlace = 0): Uint8Array {
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr.set([8, colourType, 0, 0, interlace], 8);
  const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Uint8Array.from(rows.flat()))), chunk('IEND', new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

describe('decodePng', () => {
  test('an RGB image comes back as RGBA with full alpha', () => {
    const img = decodePng(png(2, 2, 2, [[0, 10, 20, 30, 40, 50, 60], [0, 70, 80, 90, 100, 110, 120]]));
    expect([img.width, img.height]).toEqual([2, 2]);
    expect([...img.data]).toEqual([10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255, 100, 110, 120, 255]);
  });
  test('an RGBA image keeps its alpha', () => {
    const img = decodePng(png(1, 1, 6, [[0, 1, 2, 3, 4]]));
    expect([...img.data]).toEqual([1, 2, 3, 4]);
  });
  test('undoes every filter type (none, sub, up, average, Paeth)', () => {
    // 2×5 RGB; each row uses a different filter. Expected values worked by hand.
    const img = decodePng(png(2, 5, 2, [
      [0, 10, 10, 10, 20, 20, 20],          // none
      [1, 5, 5, 5, 1, 1, 1],                // sub:   5 | 5+1
      [2, 1, 1, 1, 1, 1, 1],                // up:    5+1 | 6+1
      [3, 10, 10, 10, 10, 10, 10],          // avg:   10+floor(6/2)=13 | 10+floor((13+7)/2)=20
      [4, 1, 1, 1, 1, 1, 1],                // paeth: 1+13=14 | 1+paeth(14,20,13)=1+20=21
    ]));
    const px = (x: number, y: number) => img.data[(y * 2 + x) * 4];
    expect([px(0, 0), px(1, 0)]).toEqual([10, 20]);
    expect([px(0, 1), px(1, 1)]).toEqual([5, 6]);
    expect([px(0, 2), px(1, 2)]).toEqual([6, 7]);
    expect([px(0, 3), px(1, 3)]).toEqual([13, 20]);
    expect([px(0, 4), px(1, 4)]).toEqual([14, 21]);
  });
  test('refuses what it cannot read: a bad signature, an interlaced image', () => {
    expect(() => decodePng(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]))).toThrow();
    expect(() => decodePng(png(1, 1, 2, [[0, 1, 2, 3]], 1))).toThrow();
  });
});
