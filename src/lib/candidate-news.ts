/**
 * News about a candidate, sent by members: a link to a report published elsewhere, its title and a short
 * description. OnNepal keeps no article text, only these three, and nothing is public until an admin publishes
 * it. Pure and tested; queries in src/lib/db/queries/candidate-news.ts.
 *
 * The title and description are the member's, or, when they ask, what the linked page says about itself
 * (its og:title / og:description or <title> / meta description: `pageMeta`), which they can then edit.
 */

export const NEWS_TITLE_MAX = 200;
export const NEWS_DESCRIPTION_MAX = 300;
export const NEWS_URL_MAX = 600;
/** Reports one member may have waiting for review at once. */
export const MAX_PENDING_NEWS = 10;
/** Links one member may send in a day, withdrawn and declined ones included: each one notifies every admin. */
export const MAX_NEWS_PER_DAY = 20;
/** "Fill from the link" lookups one member may make in an hour: each makes the site fetch a page. */
export const MAX_PREVIEWS_PER_HOUR = 30;

export type NewsStatus = 'pending' | 'approved' | 'rejected';

export interface CleanNews { url: string; title: string; description: string; site: string }

/** Text on one line, without markup or control characters, trimmed to `max`. */
export function plain(s: unknown, max: number): string {
  if (typeof s !== 'string') return '';
  return s
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

/**
 * A link that may be published: http or https, with a public host name (not an address, not this machine or a
 * local name), no user name or password in it. The fragment is dropped. Null otherwise.
 */
export function publicUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length > NEWS_URL_MAX) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.startsWith('[') || host.includes(':')) return null;
  if (/(^|\.)(localhost|local|internal|lan|home|test|example|invalid|onion)$/.test(host)) return null;
  if (u.port && u.port !== '80' && u.port !== '443') return null;
  u.hash = '';
  return u;
}

/** The site a link is on, as people know it: "kathmandupost.com". */
export const siteOf = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, '');

export function cleanNews(body: Record<string, unknown>): { ok: true; value: CleanNews } | { ok: false; error: string } {
  const u = publicUrl(body.url);
  if (!u) return { ok: false, error: 'Give the full web address of a published report, starting with https://.' };
  const title = plain(body.title, NEWS_TITLE_MAX);
  if (title.length < 8) return { ok: false, error: 'Give the report’s headline (at least 8 characters).' };
  const description = plain(body.description, NEWS_DESCRIPTION_MAX);
  return { ok: true, value: { url: u.toString(), title, description, site: siteOf(u) } };
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** The value of a <meta> whose property or name is one of `keys`, in the order given. */
function meta(html: string, keys: string[]): string {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const key of keys) {
    for (const tag of tags) {
      const attr = (name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
      const which = attr('property') ?? attr('name');
      const v = which ? (which[2] ?? which[3] ?? which[4] ?? '') : '';
      if (v.toLowerCase() !== key) continue;
      const c = attr('content');
      const content = c ? (c[2] ?? c[3] ?? c[4] ?? '') : '';
      if (content.trim()) return content;
    }
  }
  return '';
}

/** What a page says about itself, from the start of its HTML: a title and a description, each plain text. */
export function pageMeta(html: string): { title: string; description: string } {
  const head = html.slice(0, 300_000);
  const title = meta(head, ['og:title', 'twitter:title']) || head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
  const description = meta(head, ['og:description', 'twitter:description', 'description']);
  return { title: plain(decode(title), NEWS_TITLE_MAX), description: plain(decode(description), NEWS_DESCRIPTION_MAX) };
}

/** What every list of these says. */
export const NEWS_NOTE = 'Links to reports published elsewhere, sent by members and checked by OnNepal before they appear. The headline and summary are the publisher’s or the member’s, not OnNepal’s; read the report itself.';
