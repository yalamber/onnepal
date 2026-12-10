/**
 * Where to go after signing in: the `next` value from the link, but only
 * when it is a path on this site. Anything else (another site, a scheme, a
 * protocol-relative address, the sign-in pages themselves) becomes "/".
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || raw.length > 4000) return '/';
  if (!/^\/(?![/\\])/.test(raw) || /[\u0000-\u001f\u007f]/.test(raw)) return '/';
  if (/^\/(login|signup)(?:[/?#]|$)/.test(raw)) return '/';
  return raw;
}
