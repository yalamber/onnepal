import { getSession } from '@/lib/auth/session';
import { json, readBody, tooLarge } from '@/lib/helpers/routes-api';
import { MAX_PREVIEWS_PER_HOUR, pageMeta, publicUrl, siteOf } from '@/lib/candidate-news';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { spendBudget } from '@/lib/db/queries/api-budget';

const MAX_BYTES = 400_000;

/**
 * What a linked page says about itself, to fill in the form: `{ url }` → `{ title, description, site }`.
 * Signed-in members only; only public http(s) addresses; the first 400 kB of the page; 8 seconds. Nothing is
 * kept. The member can edit what comes back, and an admin reads it before anything is shown.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return json({ error: 'Sign in again to look the link up.' }, 401);
  const body = await readBody(request);
  if (body === 'too-large') return tooLarge();
  const u = publicUrl(body?.url);
  if (!u) return json({ error: 'Give the full web address of a published report, starting with https://.' }, 400);
  const hour = new Date().toISOString().slice(0, 13);
  if (!(await spendBudget(getDb(getD1Database()), `news-preview:${session.userId}:${hour}`, MAX_PREVIEWS_PER_HOUR, 7_200))) {
    return json({ error: 'Too many lookups this hour: type the headline yourself.' }, 429);
  }
  try {
    // Redirects are followed by hand, a few at most, each to an address a link itself could go to.
    let at = u;
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetch(at.toString(), {
        headers: { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com)', Accept: 'text/html,application/xhtml+xml' },
        redirect: 'manual',
        signal: AbortSignal.timeout(8_000),
      });
      if (res.status < 300 || res.status >= 400) break;
      await res.body?.cancel().catch(() => {});
      const next = publicUrl(new URL(res.headers.get('location') ?? '', at).toString());
      if (!next || hop === 3) return json({ title: '', description: '', site: siteOf(u) });
      at = next;
    }
    if (!res) return json({ title: '', description: '', site: siteOf(u) });
    if (!res.ok || !/html/i.test(res.headers.get('content-type') ?? '') || !res.body) return json({ title: '', description: '', site: siteOf(u) });
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    await reader.cancel().catch(() => {});
    const all = new Uint8Array(Math.min(size, MAX_BYTES));
    let filled = 0;
    for (const c of chunks) { const part = c.subarray(0, all.length - filled); all.set(part, filled); filled += part.length; if (filled >= all.length) break; }
    const html = new TextDecoder().decode(all);
    return json({ ...pageMeta(html), site: siteOf(u) });
  } catch {
    return json({ title: '', description: '', site: siteOf(u) });
  }
}
