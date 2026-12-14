/**
 * The daily check, on the server: gathers who holds each office as recorded and the last three days' headlines,
 * and runs the pure comparisons in ./parliament.ts. The admin page runs it when opened; the hourly cron runs it
 * once a day and tells the admins when it finds something new. Flags never change a page.
 */
import type { Database } from '@/lib/db';
import { getNewsSince } from '@/lib/db/queries/daily';
import { approvedChangesByOffice } from '@/lib/db/queries/office-changes';
import { readCheckState, writeCheckState } from '@/lib/db/queries/office-check';
import { notifyAllAdmins } from '@/lib/db/queries/notifications';
import { kathmanduToday } from '@/lib/calendar/bs';
import { allOffices, currentTerm, electedEntry, namedOffice } from './index';
import { timeline } from './changes';
import { headlineFlags, houseFlags, roleFlags, type Flag, type Holder, type Seat } from './parliament';

/** Every flag, dismissed ones left out. Null when the ward chairs could not be read (the check is then not run). */
export async function runOfficeCheck(db: Database, nowMs: number): Promise<{ flags: Flag[]; dismissed: number } | null> {
  const [changes, state, news] = await Promise.all([approvedChangesByOffice(db), readCheckState(db), getNewsSince(db, nowMs - 3 * 86_400_000)]);
  const offices = allOffices();
  const seats: Seat[] = [];
  const holders: Holder[] = [];
  const named: Record<string, string | null> = {};
  for (const o of offices) {
    const t = await currentTerm(o);
    if (t === 'gone') return null;
    const list = changes.get(o.slug) ?? [];
    const line = timeline(t ? electedEntry(t) : null, list);
    const now = line.current;
    // The Nepali name of whoever holds it now: the elected holder's, or the one given with the change.
    const nowNe = now ? now.nameNe : '';
    if (o.ref.kind === 'named') { named[o.ref.key] = now ? now.nameNe || now.name : null; continue; }
    if (o.ref.kind === 'house' && o.constituency) {
      seats.push({ office: o.slug, title: o.title, districtSlug: o.constituency.districtSlug, number: o.constituency.number, holderNe: nowNe || null, holder: now?.name ?? null });
    }
    if (now) {
      const level = o.level;
      holders.push({
        office: o.slug, title: o.title, en: now.name, ne: nowNe,
        place: [o.place.district ?? '', level?.name ?? '', level?.nameNe.split(' ')[0] ?? '', o.constituency?.nameEn ?? ''].filter(Boolean),
        needsPlace: o.ref.kind === 'ward-chair',
      });
    }
  }
  const titles = { speaker: namedOffice('speaker')!.title, 'deputy-speaker': namedOffice('deputy-speaker')!.title };
  const headlines = news.map((n) => ({ title: n.title, url: n.link, source: n.sourceName, publishedAt: n.publishedAt }));
  const all = [
    ...houseFlags(seats),
    ...roleFlags({ speaker: named.speaker ?? null, 'deputy-speaker': named['deputy-speaker'] ?? null }, titles),
    ...headlineFlags(headlines, holders),
  ];
  const dismissed = new Set(state.dismissed);
  return { flags: all.filter((f) => !dismissed.has(f.key)), dismissed: all.length - all.filter((f) => !dismissed.has(f.key)).length };
}

/** Once a day (Nepal's), from the cron: run the check and tell the admins if it found anything new. */
export async function officeCheckDaily(db: Database, now: Date): Promise<string> {
  const day = kathmanduToday(now);
  const state = await readCheckState(db);
  if (state.day === day) return 'already run today';
  const result = await runOfficeCheck(db, now.getTime());
  if (!result) return 'ward chairs could not be read';
  const seen = new Set(state.seen);
  const fresh = result.flags.filter((f) => !seen.has(f.key));
  // Keep the keys still found, so a flag that goes away and comes back counts as new again.
  await writeCheckState(db, { day, seen: result.flags.map((f) => f.key), dismissed: state.dismissed });
  if (fresh.length) {
    await notifyAllAdmins(db, {
      type: 'change_pending',
      title: `The daily check of office holders found ${fresh.length} new thing${fresh.length === 1 ? '' : 's'} to look at`,
      body: fresh.slice(0, 3).map((f) => `${f.officeTitle}: ${f.found}`).join(' · ').slice(0, 300),
      linkHref: '/admin/office-changes',
    });
  }
  return `${result.flags.length} flags, ${fresh.length} new`;
}

/** Dismiss a flag: it stays hidden while its key is the same (a different member or headline is a new flag). */
export async function dismissFlag(db: Database, key: string): Promise<void> {
  const state = await readCheckState(db);
  if (state.dismissed.includes(key)) return;
  // The newest 2,000 dismissals are kept: older ones belong to members and headlines long gone.
  await writeCheckState(db, { ...state, dismissed: [...state.dismissed, key].slice(-2000) });
}
