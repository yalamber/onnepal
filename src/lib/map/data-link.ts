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
  nameCol: number;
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

async function run(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** The `data=` value for a table, or null when it would be longer than DATA_LINK_MAX. */
export async function packDataLink(d: DataLink): Promise<string | null> {
  const json = JSON.stringify({ v: 1, t: d.text, f: d.file, n: d.nameCol, c: d.valueCol, l: d.labelCol, k: d.k, m: d.method });
  const packed = toBase64Url(await run(new TextEncoder().encode(json), new CompressionStream('deflate-raw')));
  return packed.length <= DATA_LINK_MAX ? packed : null;
}

const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** The table a `data=` value carries; null for anything that is not one of ours. */
export async function unpackDataLink(value: string): Promise<DataLink | null> {
  if (!value || value.length > DATA_LINK_MAX) return null;
  const bytes = fromBase64Url(value);
  if (!bytes) return null;
  try {
    // A link is small, but its unpacked size is not: stop reading past 20 MB.
    const json = new TextDecoder().decode(await run(bytes, new DecompressionStream('deflate-raw')));
    if (json.length > 20_000_000) return null;
    const o = JSON.parse(json) as Record<string, unknown>;
    if (o.v !== 1 || typeof o.t !== 'string' || !o.t.trim()) return null;
    return {
      text: o.t,
      file: typeof o.f === 'string' ? o.f.slice(0, 200) : null,
      nameCol: int(o.n, 0, 500) ?? 0,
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
