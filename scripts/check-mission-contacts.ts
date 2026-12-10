/**
 * Reads every page the mission contacts were taken from and lists the
 * numbers and email addresses that are no longer on it.
 *
 *   npx --yes tsx scripts/check-mission-contacts.ts
 *
 * "partial" means the page writes the number abbreviated after another one
 * ("6226665, 6226683"): look, but it is usually fine. Hours and street
 * addresses are NOT compared (address words are only listed as a hint):
 * reread those by eye on the source pages, fix the table in
 * src/lib/mission-contacts.ts, and only then move CONTACTS_CHECKED.
 * Exits 1 if a number or email is missing or a page could not be read.
 */
import { MISSION_CONTACTS, checkContact, pageText } from '../src/lib/mission-contacts';

const UA = 'Mozilla/5.0 (compatible; OnNepalBot/1.0; +https://onnepal.com)';

/** Cloudflare hides addresses as data-cfemail="<hex>": first byte is the key. */
function decodeCfEmails(html: string): string {
  return html.replace(/data-cfemail="([0-9a-f]+)"/gi, (_, hex: string) => {
    const key = parseInt(hex.slice(0, 2), 16);
    let out = '';
    for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
    return ` ${out} `;
  });
}

async function fetchText(url: string, cookie?: string): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const headers: Record<string, string> = { 'User-Agent': UA, ...(cookie ? { Cookie: cookie } : {}) };
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
      if (res.ok) return decodeCfEmails(await res.text());
    } catch { /* retry once */ }
  }
  return null;
}

/** The mission sites have a Nepali and an English view (a cookie picks one); details can differ, so read both. */
async function read(url: string): Promise<string | null> {
  const [ne, en] = await Promise.all([fetchText(url), fetchText(url, 'preferred_language=en')]);
  return ne == null && en == null ? null : `${ne ?? ''}\n${en ?? ''}`;
}

async function main() {
  let bad = 0;
  let partials = 0;
  let addressNotes = 0;
  for (const [id, contact] of Object.entries(MISSION_CONTACTS)) {
    const pages = await Promise.all(contact.sources.map(read));
    const unread = contact.sources.filter((_, i) => pages[i] == null);
    const { missing, partial } = checkContact(contact, pages.filter(Boolean).join('\n'));
    // Not a failure: addresses are rewritten into one line, so only their words are compared.
    const text = pageText(pages.filter(Boolean).join('\n')).toLowerCase();
    const words = (contact.address ?? '').toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];
    const lost = words.filter((w) => !text.includes(w));
    const notes = [
      ...(lost.length ? [`address words not on the page: ${lost.join(', ')}`] : []),
      ...unread.map((u) => `could not read ${u}`),
      ...missing.map((m) => `MISSING ${m}`),
      ...partial.map((p) => `partial ${p}`),
    ];
    if (unread.length || missing.length) bad++;
    partials += partial.length;
    if (lost.length) addressNotes++;
    console.log(`${notes.length ? (unread.length || missing.length ? '✗' : '~') : '✓'} ${id}${notes.length ? `\n    ${notes.join('\n    ')}` : ''}`);
  }
  if (bad) { console.error(`\n${bad} mission(s) need a look.`); process.exit(1); }
  console.log(`\nEvery number and email is on its source page (${partials} abbreviated there, ${addressNotes} address note(s) above).`);
  console.log('Hours and street addresses were not compared: reread them by eye before moving CONTACTS_CHECKED.');
}

main();
