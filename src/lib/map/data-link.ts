/**
 * A link that carries a "Your data" table, so a map made from it can be sent to someone. Pure and tested.
 *
 * The table travels in the link's fragment (`#…&data=…`), which a browser never sends to any server: it goes
 * only to whoever is given the link. It is compressed (deflate) and written in URL-safe base64. The map reads
 * it once on opening, takes it out of the address bar at once, and no ad script is loaded on a page opened
 * with one (`hasDataLink`, used by `adsAllowed`). Links longer than DATA_LINK_MAX are not made: some
 * messaging apps cut long links, and a cut link would open as nothing.
 */
import type { BreakMethod } from '@/lib/data-join';

export interface DataLink {
  /** The table as pasted or read from the file. */
  text: string;
  /** Its file's name, if it came from one. */
  file: string | null;
  /** The district column; null to let the table's own guess stand. */
  nameCol: number | null;
  valueCol: number | null;
  labelCol: number | null;
  k: number;
  method: BreakMethod;
}

/** The most characters the `data=` part may have. */
export const DATA_LINK_MAX = 30_000;
const KEY = 'data';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** The most a link's table may unpack to: a table that packs into DATA_LINK_MAX is far smaller. */
export const DATA_LINK_UNPACKED_MAX = 4_000_000;

/** Whether this browser can make and read such links (CompressionStream with deflate-raw). */
export function dataLinksSupported(): boolean {
  try {
    return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function' && !!new DecompressionStream('deflate-raw');
  } catch {
    return false;
  }
}

/** Runs bytes through a (de)compression stream, stopping with null past `limit` bytes out. */
async function run(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array | null> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** The `data=` value for a table, or null when it would be longer than DATA_LINK_MAX. Throws where the browser cannot compress. */
export async function packDataLink(d: DataLink): Promise<string | null> {
  const json = JSON.stringify({ v: 1, t: d.text, f: d.file, n: d.nameCol, c: d.valueCol, l: d.labelCol, k: d.k, m: d.method });
  const packed = toBase64Url((await run(new TextEncoder().encode(json), new CompressionStream('deflate-raw')))!);
  return packed.length <= DATA_LINK_MAX ? packed : null;
}

const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** The table a `data=` value carries; null for anything that is not one of ours. */
export async function unpackDataLink(value: string): Promise<DataLink | null> {
  if (!value || value.length > DATA_LINK_MAX) return null;
  const bytes = fromBase64Url(value);
  if (!bytes) return null;
  try {
    // A link is small, but what it unpacks to need not be: stop reading past DATA_LINK_UNPACKED_MAX.
    const out = await run(bytes, new DecompressionStream('deflate-raw'), DATA_LINK_UNPACKED_MAX);
    if (!out) return null;
    const json = new TextDecoder().decode(out);
    const o = JSON.parse(json) as Record<string, unknown>;
    if (o.v !== 1 || typeof o.t !== 'string' || !o.t.trim()) return null;
    return {
      text: o.t,
      file: typeof o.f === 'string' ? o.f.slice(0, 200) : null,
      nameCol: int(o.n, 0, 500),
      valueCol: int(o.c, 0, 500),
      labelCol: int(o.l, 0, 500),
      k: int(o.k, 3, 6) ?? 5,
      method: o.m === 'equal' ? 'equal' : 'quantile',
    };
  } catch {
    return null;
  }
}

/** The `data=` value in a link's fragment, or null. */
export function dataLinkFromHash(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  for (const part of raw.split('&')) if (part.startsWith(`${KEY}=`)) return part.slice(KEY.length + 1) || null;
  return null;
}

/** Whether a fragment carries a table. */
export const hasDataLink = (hash: string) => dataLinkFromHash(hash) !== null;

/** The fragment without its table. */
export function withoutDataLink(hash: string): string {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  return raw.split('&').filter((p) => p && !p.startsWith(`${KEY}=`)).join('&');
}

/** A link to this map view that carries the table: the view's own fragment plus `data=`. */
export function dataLinkUrl(origin: string, path: string, viewHash: string, packed: string): string {
  const view = withoutDataLink(viewHash);
  return `${origin}${path}#${view ? `${view}&` : ''}${KEY}=${packed}`;
}
