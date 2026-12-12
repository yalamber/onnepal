import type { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbers } from '@/lib/db/queries/daily';
import { embedCurrencies, todayWidgetHtml } from '@/lib/embed';

/**
 * "Nepal today" for another site's frame: a page whole in itself, read from
 * the stored figures only. It may be framed anywhere, runs no script and
 * loads nothing, and search engines are asked not to list it.
 */
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const snap = await getNumbers(getDb(getD1Database())).catch((e) => {
    console.error('[embed/today] failed', e);
    return null;
  });
  const numbers = snap?.numbers ?? null;
  let html: string;
  try {
    html = todayWidgetHtml({
      numbers,
      fetchedAt: snap?.fetchedAt ?? null,
      currencies: embedCurrencies(query.get('currency')),
      theme: query.get('theme') === 'dark' ? 'dark' : 'light',
      now: new Date(),
    });
  } catch (e) {
    // Stored figures in a shape nobody expected: the empty widget, never an error page in someone else's site.
    console.error('[embed/today] could not be written', e);
    html = todayWidgetHtml({ numbers: null, fetchedAt: null, currencies: [], theme: query.get('theme') === 'dark' ? 'dark' : 'light', now: new Date() });
  }
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // The reader's browser keeps it ten minutes; short when there is nothing to show, so an empty widget does not stick.
      'Cache-Control': numbers ? 'public, max-age=600' : 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors *; base-uri 'none'; form-action 'none'",
      'X-Robots-Tag': 'noindex',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
