import type { NextRequest } from 'next/server';
import { dateWidgetHtml, secondsToKathmanduMidnight } from '@/lib/embed';

/**
 * Today's Nepali date for another site's frame. Worked out from the calendar's
 * own table, so it asks nothing of the database or anyone else. A reader's
 * browser may keep it ten minutes, but never past midnight in Nepal.
 */
export function GET(request: NextRequest) {
  const now = new Date();
  const html = dateWidgetHtml({ now, theme: request.nextUrl.searchParams.get('theme') === 'dark' ? 'dark' : 'light' });
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': `public, max-age=${Math.min(600, secondsToKathmanduMidnight(now))}`,
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors *; base-uri 'none'; form-action 'none'",
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
