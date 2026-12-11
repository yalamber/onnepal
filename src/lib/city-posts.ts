/**
 * What members can post on the pages for cities abroad: a place, an event,
 * a tip, a question, or an answer to a question. Everything is plain text,
 * waits for an admin, and is credited to the member's display name. These
 * are the rules; storage is in `db/queries/city-posts.ts`.
 */
import { diasporaCityBySlug } from './nepal-cities';
import { cleanPlainText, hasWords } from './plain-text';

export { cleanPlainText };
const cleanText = cleanPlainText;

export type CityPostKind = 'place' | 'event' | 'tip' | 'question' | 'answer';
export type CityPostStatus = 'pending' | 'approved' | 'rejected';

export const CITY_POST_KINDS: CityPostKind[] = ['place', 'event', 'tip', 'question', 'answer'];

export const PLACE_CATEGORIES = {
  restaurant: 'Restaurant or café',
  grocery: 'Grocery or shop',
  temple: 'Temple or place of worship',
  association: 'Association or community group',
  remittance: 'Remittance or money transfer',
  service: 'Other service',
} as const;
export type PlaceCategory = keyof typeof PLACE_CATEGORIES;

const isPlaceCategory = (v: unknown): v is PlaceCategory => typeof v === 'string' && Object.hasOwn(PLACE_CATEGORIES, v);

/** The label for a stored kind of place; '' for anything that is not one of ours. */
export function placeCategoryLabel(v: unknown): string {
  return isPlaceCategory(v) ? PLACE_CATEGORIES[v] : '';
}

export interface CityPostDetails {
  category?: PlaceCategory;
  address?: string;
  link?: string;
  /** YYYY-MM-DD */
  date?: string;
  time?: string;
  venue?: string;
}

/** A post as the public sees it. */
export interface CityPost {
  id: string;
  kind: CityPostKind;
  parentId: string | null;
  title: string;
  body: string;
  details: CityPostDetails;
  /** The member's display name when they posted. */
  by: string;
  createdAt: number;
}

/** A member may have this many posts waiting for review at once. */
export const MAX_PENDING_CITY_POSTS = 5;
export const MAX_TIP = 400;
export const MAX_QUESTION = 300;
export const MAX_ANSWER = 600;
export const MAX_NOTE = 400;
const MAX_LINK = 300;

/** Only the pages for cities abroad take posts. */
export function canPostToCity(slug: string): boolean {
  return diasporaCityBySlug(slug) != null;
}

/** '' for none, the tidied address for a web link, null for anything else. */
export function cleanLink(v: unknown): string | null {
  if (v == null || v === '') return '';
  if (typeof v !== 'string') return null;
  const raw = v.trim();
  if (!raw) return '';
  if (/\s/.test(raw) || raw.length > MAX_LINK) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    // "https://onnepal.com@evil.example/" reads as one site and leads to another.
    if (url.username || url.password) return null;
    // A named site: no bare IP addresses, no single-label or malformed hosts.
    const labels = url.hostname.split('.');
    if (labels.length < 2 || labels.some((l) => !l) || !/^([a-z]{2,}|xn--[a-z0-9-]+)$/i.test(labels[labels.length - 1])) return null;
    return url.href.length > MAX_LINK ? null : url.href;
  } catch {
    return null;
  }
}

const dayNumber = (iso: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  // 2026-02-30 would roll into March: not a date
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return Math.floor(t.getTime() / 86_400_000);
};

/** Today's date (YYYY-MM-DD) in Kathmandu, the site's clock. */
export function kathmanduToday(now: Date = new Date()): string {
  return new Date(now.getTime() + (5 * 60 + 45) * 60_000).toISOString().slice(0, 10);
}

/**
 * An event is kept through its own day wherever the city is (cities abroad
 * run up to a day behind Kathmandu), then dropped.
 */
export function eventIsOver(date: string, today: string): boolean {
  const d = dayNumber(date);
  const t = dayNumber(today);
  return d == null || t == null ? true : d < t - 1;
}

export interface CleanCityPost {
  kind: CityPostKind;
  parentId: string | null;
  title: string;
  body: string;
  details: CityPostDetails;
}

type Result = { ok: true; value: CleanCityPost } | { ok: false; error: string };
const no = (error: string): Result => ({ ok: false, error });

/** Check and tidy what a member sent. `today` is YYYY-MM-DD. */
export function cleanCityPost(raw: Record<string, unknown>, today: string): Result {
  const kind = raw.kind as CityPostKind;
  if (!CITY_POST_KINDS.includes(kind)) return no('Say what you are posting: a place, an event, a tip, a question or an answer.');
  const body = cleanText(raw.body, true);

  if (kind === 'place') {
    const title = cleanText(raw.title, false);
    if (title.length < 2 || title.length > 80 || !hasWords(title)) return no('Give the place its name, 2 to 80 characters.');
    if (!isPlaceCategory(raw.category)) return no('Choose the kind of place.');
    const address = cleanText(raw.address, false);
    if (address.length > 160) return no('Keep the address to 160 characters.');
    const link = cleanLink(raw.link);
    if (link == null) return no('That link is not a web address. Leave it out or paste one that starts with https://');
    if (body.length > MAX_NOTE) return no(`Keep the note to at most ${MAX_NOTE} characters.`);
    return { ok: true, value: { kind, parentId: null, title, body, details: { category: raw.category, ...(address ? { address } : {}), ...(link ? { link } : {}) } } };
  }

  if (kind === 'event') {
    const title = cleanText(raw.title, false);
    if (title.length < 3 || title.length > 100 || !hasWords(title)) return no('Give the event a title of 3 to 100 characters.');
    const date = typeof raw.date === 'string' ? raw.date.trim() : '';
    const day = dayNumber(date);
    if (day == null) return no('Choose the date of the event.');
    if (eventIsOver(date, today)) return no('That date has passed.');
    if (day > dayNumber(today)! + 730) return no('That date is more than two years away.');
    const time = cleanText(raw.time, false);
    if (time.length > 40) return no('Keep the time to 40 characters, for example "6 pm".');
    const venue = cleanText(raw.venue, false);
    if (venue.length > 120) return no('Keep the venue to 120 characters.');
    const link = cleanLink(raw.link);
    if (link == null) return no('That link is not a web address. Leave it out or paste one that starts with https://');
    if (body.length > MAX_NOTE) return no(`Keep the note to at most ${MAX_NOTE} characters.`);
    return { ok: true, value: { kind, parentId: null, title, body, details: { date, ...(time ? { time } : {}), ...(venue ? { venue } : {}), ...(link ? { link } : {}) } } };
  }

  const parentId = kind === 'answer' && typeof raw.parentId === 'string' && raw.parentId.trim() ? raw.parentId.trim().slice(0, 64) : null;
  if (kind === 'answer' && !parentId) return no('Say which question you are answering.');
  const [min, max] = kind === 'tip' ? [10, MAX_TIP] : kind === 'question' ? [10, MAX_QUESTION] : [2, MAX_ANSWER];
  if (body.length < min) return no(`Write at least ${min} characters.`);
  if (!hasWords(body)) return no('Write it in words.');
  if (body.length > max) return no(`Keep it to at most ${max} characters.`);
  return { ok: true, value: { kind, parentId, title: '', body, details: {} } };
}

export interface CityBoard {
  places: CityPost[];
  events: CityPost[];
  tips: CityPost[];
  questions: Array<CityPost & { answers: CityPost[] }>;
}

/** Approved posts laid out for the page: places by name, coming events by date, newest tips, questions with their answers. */
export function groupCityPosts(posts: CityPost[], today: string): CityBoard {
  const of = (kind: CityPostKind) => posts.filter((p) => p.kind === kind);
  const answers = of('answer').sort((a, b) => a.createdAt - b.createdAt);
  return {
    places: of('place').sort((a, b) => a.title.localeCompare(b.title)),
    events: of('event').filter((e) => e.details.date && !eventIsOver(e.details.date, today)).sort((a, b) => (a.details.date! < b.details.date! ? -1 : a.details.date! > b.details.date! ? 1 : 0)),
    tips: of('tip').sort((a, b) => b.createdAt - a.createdAt),
    questions: of('question').sort((a, b) => b.createdAt - a.createdAt).map((q) => ({ ...q, answers: answers.filter((a) => a.parentId === q.id) })),
  };
}

/**
 * An answer is listed only with its question: when a question is withdrawn
 * or taken down, the answers under it go from the public list as well.
 */
export function dropOrphanAnswers<T extends { id: string; kind: CityPostKind; parentId: string | null }>(posts: T[]): T[] {
  const questions = new Set(posts.filter((p) => p.kind === 'question').map((p) => p.id));
  return posts.filter((p) => p.kind !== 'answer' || (p.parentId != null && questions.has(p.parentId)));
}

/** A display name that could pass for the site, a mission or an authority: shown with a warning in the review queue. */
export function looksOfficial(name: string): boolean {
  return /on\s*nepal|embassy|consulate|official|admin|moderator|government|ministry/i.test(name);
}

/** What a post is called in a list or a notification. */
export function postHeadline(post: { kind: CityPostKind; title: string; body: string }): string {
  if (post.title) return post.title;
  const line = post.body.replace(/\s+/g, ' ').trim();
  return line.length > 60 ? `${line.slice(0, 60)}…` : line;
}

export const KIND_LABEL: Record<CityPostKind, string> = { place: 'Place', event: 'Event', tip: 'Tip', question: 'Question', answer: 'Answer' };

/** The form's address, for a kind (and the question being answered). */
export function postFormHref(citySlug: string, kind: CityPostKind, questionId?: string): string {
  return `/city/${citySlug}/post?kind=${kind}${questionId ? `&to=${encodeURIComponent(questionId)}` : ''}`;
}
