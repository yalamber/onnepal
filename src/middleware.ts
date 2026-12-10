import { NextRequest, NextResponse } from 'next/server';
import { retiredRedirect } from '@/lib/retired-routes';
import { trekFileRequest } from '@/lib/treks/files';
import { sharedTrekFileRequest } from '@/lib/treks/shared';

export function middleware(request: NextRequest) {
  const url = request.nextUrl.clone();

  // Markdown endpoint for AI agents: /voices/<slug>.md → /api/voices/<slug>/md.
  // Lets agents fetch raw article content with YAML frontmatter without
  // scraping the rendered detail page. See /llms.txt for the contract.
  // Path-based rewrite (not ?format=) because vinext's middleware doesn't
  // reliably forward modified query strings to the matched route handler.
  const mdMatch = url.pathname.match(/^\/voices\/([a-z0-9-]+)\.md$/);
  if (mdMatch) {
    url.pathname = `/api/voices/${mdMatch[1]}/md`;
    return NextResponse.rewrite(url);
  }

  // Member-shared trek downloads: /treks/shared/<slug>.gpx|kml → /api/treks/shared/<slug>/<format>.
  const sharedFile = sharedTrekFileRequest(url.pathname);
  if (sharedFile) {
    url.pathname = `/api/treks/shared/${sharedFile.slug}/${sharedFile.format}`;
    return NextResponse.rewrite(url);
  }

  // Trek downloads: /treks/<slug>.gpx|kml → /api/treks/<slug>/<format>.
  const trekFile = trekFileRequest(url.pathname);
  if (trekFile) {
    url.pathname = `/api/treks/${trekFile.slug}/${trekFile.format}`;
    return NextResponse.rewrite(url);
  }

  // The marketplace sections and business pages (including the old
  // <name>.onnepal.com subdomains) are retired: send their addresses on.
  const target = retiredRedirect(request.headers.get('host') || '', url.pathname);
  if (target) return NextResponse.redirect(new URL(target, request.nextUrl.origin), 301);

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next|api|assets|tiles|map-assets|static|_vinext|favicon\\.ico|icon\\.svg).*)'],
};
