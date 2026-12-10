/**
 * Where old addresses go now that the marketplace and business pages are
 * retired. Pure, so the middleware stays a thin wrapper and this is testable.
 */

const RETIRED_PREFIXES = [
  '/classifieds', '/jobs', '/lost-found', '/pros', '/discussions', '/directory',
  '/dashboard', '/onboarding', '/create-business', '/site',
];

const APEX = 'onnepal.com';

/**
 * Subdomains that are not old business pages. `images` is the R2 bucket's
 * public address (images and map tiles): it must never be redirected.
 */
const KEPT_SUBDOMAINS = new Set(['www', 'images']);

/** Hosts that are the site itself; any other *.onnepal.com was a business page. */
function subdomainOf(host: string): { sub: string; apexOrigin: string } | null {
  const [name, port] = host.toLowerCase().split(':');
  if (name.endsWith(`.${APEX}`)) {
    return { sub: name.slice(0, -(APEX.length + 1)), apexOrigin: `https://${APEX}` };
  }
  if (name.endsWith('.localhost')) {
    return { sub: name.slice(0, -'.localhost'.length), apexOrigin: `http://localhost${port ? `:${port}` : ''}` };
  }
  return null;
}

/**
 * Where to send the request, or null when it should be served normally.
 * An old business subdomain gets the main site's absolute URL; a retired
 * section gets a path on the same host (the caller resolves it against the
 * request, so this never has to guess the scheme from the Host header).
 */
export function retiredRedirect(host: string, pathname: string): string | null {
  const sub = subdomainOf(host);
  if (sub && !KEPT_SUBDOMAINS.has(sub.sub)) return `${sub.apexOrigin}/`;

  const hit = RETIRED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!hit) return null;

  // Account settings used to live inside the business dashboard.
  return pathname === '/dashboard/account' ? '/account' : '/';
}
