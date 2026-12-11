/**
 * A key that stands for one visitor for a short while, for per-visitor
 * limits on public addresses. It is a keyed hash of their network address
 * and the time window: the address itself is never stored, the key cannot
 * be turned back into it without the site's secret, and a new window gives
 * a new key, so nothing links one hour's visits to the next.
 */

/** IPv4: the address. IPv6: its first four groups (the /64 a household or phone is given). */
export function networkOf(ip: string | null | undefined): string {
  const v = (ip ?? '').trim().toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) return v;
  if (!/^[0-9a-f:]+$/.test(v) || !v.includes(':')) return 'unknown';
  const [head, tail = ''] = v.split('::');
  const left = head ? head.split(':') : [];
  const right = v.includes('::') ? (tail ? tail.split(':') : []) : [];
  const groups = v.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  if (groups.length !== 8) return 'unknown';
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

export async function visitorKey(ip: string | null | undefined, secret: string, window: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${window}|${networkOf(ip)}`));
  return [...new Uint8Array(mac)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}
