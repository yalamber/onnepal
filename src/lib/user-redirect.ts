/**
 * Where an old `/user/<id>` address goes: the member's profile when they have
 * a username, the homepage otherwise. Kept apart from the page so it can be
 * tested: the page once called `redirect()` inside a `try`, whose `catch`
 * swallowed the redirect itself, so every such link went to the homepage.
 */
export function userRedirectTarget(user: { username?: string | null } | null | undefined): string {
  const name = typeof user?.username === 'string' ? user.username.trim() : '';
  return name ? `/profile/${encodeURIComponent(name)}` : '/';
}
