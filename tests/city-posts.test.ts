import { describe, test, expect } from 'vitest';
import {
  cleanCityPost, cleanLink, eventIsOver, groupCityPosts, postHeadline, postFormHref, canPostToCity,
  MAX_TIP, type CityPost,
} from '@/lib/city-posts';

const TODAY = '2026-12-11';
const ok = (raw: Record<string, unknown>) => {
  const r = cleanCityPost(raw, TODAY);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const err = (raw: Record<string, unknown>) => {
  const r = cleanCityPost(raw, TODAY);
  return r.ok ? null : r.error;
};

describe('cleanLink', () => {
  test('web addresses only, tidied', () => {
    expect(cleanLink(' https://example.com/menu ')).toBe('https://example.com/menu');
    expect(cleanLink('example.com')).toBe('https://example.com/');
    expect(cleanLink('')).toBe('');
    expect(cleanLink(undefined)).toBe('');
  });
  test('anything else is refused', () => {
    expect(cleanLink('javascript:alert(1)')).toBeNull();
    expect(cleanLink('mailto:a@b.co')).toBeNull();
    expect(cleanLink('http://')).toBeNull();
    expect(cleanLink('not a link')).toBeNull();
    expect(cleanLink(`https://example.com/${'a'.repeat(400)}`)).toBeNull();
    expect(cleanLink(42)).toBeNull();
  });
});

describe('cleanCityPost', () => {
  test('a place: name, kind of place, and optional address, link and note', () => {
    expect(ok({ kind: 'place', title: '  Himalayan   Kitchen ', category: 'restaurant', address: ' Al Mansoura,  Doha ', link: 'himalayan.example', body: 'Dal bhat\r\nevery day.' }))
      .toEqual({ kind: 'place', parentId: null, title: 'Himalayan Kitchen', body: 'Dal bhat\nevery day.', details: { category: 'restaurant', address: 'Al Mansoura, Doha', link: 'https://himalayan.example/' } });
    expect(ok({ kind: 'place', title: 'Pashupati Store', category: 'grocery' }).details).toEqual({ category: 'grocery' });
  });
  test('a place needs a name and a kind we know', () => {
    expect(err({ kind: 'place', title: 'A', category: 'restaurant' })).toMatch(/name/i);
    expect(err({ kind: 'place', title: 'Good Shop', category: 'casino' })).toMatch(/kind of place/i);
    expect(err({ kind: 'place', title: 'Good Shop', category: 'grocery', link: 'ftp://x' })).toMatch(/link/i);
  });
  test('an event: title and a date that has not passed', () => {
    expect(ok({ kind: 'event', title: 'Dashain gathering', date: '2026-12-20', time: ' 6 pm ', venue: 'Community hall', body: '' }))
      .toEqual({ kind: 'event', parentId: null, title: 'Dashain gathering', body: '', details: { date: '2026-12-20', time: '6 pm', venue: 'Community hall' } });
    expect(ok({ kind: 'event', title: 'Tonight', date: TODAY }).details).toEqual({ date: TODAY });
    expect(err({ kind: 'event', title: 'Old one', date: '2026-12-01' })).toMatch(/passed/i);
    expect(err({ kind: 'event', title: 'Far off', date: '2029-01-01' })).toMatch(/two years/i);
    expect(err({ kind: 'event', title: 'Bad', date: '2026-02-30' })).toMatch(/date/i);
    expect(err({ kind: 'event', title: 'Bad', date: 'soon' })).toMatch(/date/i);
  });
  test('a tip and a question are a few lines of plain text', () => {
    expect(ok({ kind: 'tip', body: '  Metro day pass is cheaper\n\n\n\nthan two taxis.  ' }).body).toBe('Metro day pass is cheaper\n\nthan two taxis.');
    expect(ok({ kind: 'tip', body: 'x'.repeat(MAX_TIP), title: 'ignored' }).title).toBe('');
    expect(err({ kind: 'tip', body: 'short' })).toMatch(/at least/i);
    expect(err({ kind: 'tip', body: 'x'.repeat(MAX_TIP + 1) })).toMatch(/at most/i);
    expect(ok({ kind: 'question', body: 'Where can I renew a passport photo?' }).kind).toBe('question');
  });
  test('an answer belongs to a question', () => {
    expect(ok({ kind: 'answer', parentId: 'q1', body: 'Try the studio near the embassy.' }).parentId).toBe('q1');
    expect(err({ kind: 'answer', body: 'Try the studio near the embassy.' })).toMatch(/question/i);
    expect(ok({ kind: 'tip', parentId: 'q1', body: 'A tip does not hang off anything.' }).parentId).toBeNull();
  });
  test('control characters and unknown kinds are refused or removed', () => {
    expect(ok({ kind: 'tip', body: 'Zero\u0000 width​ and\u0007 bells are dropped.' }).body).toBe('Zero width and bells are dropped.');
    expect(err({ kind: 'advert', body: 'Buy now, great prices here.' })).toMatch(/what you are posting/i);
    expect(err({})).toBeTruthy();
  });
});

describe('eventIsOver', () => {
  test('an event stays up through its day everywhere, then goes', () => {
    expect(eventIsOver('2026-12-11', '2026-12-11')).toBe(false);
    expect(eventIsOver('2026-12-10', '2026-12-11')).toBe(false); // still that day west of Nepal
    expect(eventIsOver('2026-12-09', '2026-12-11')).toBe(true);
    expect(eventIsOver('2027-01-01', '2026-12-11')).toBe(false);
  });
});

describe('groupCityPosts', () => {
  const p = (over: Partial<CityPost>): CityPost => ({ id: 'x', kind: 'tip', parentId: null, title: '', body: 'b', details: {}, by: 'Asha', createdAt: 1, ...over });
  test('places by name, events by date without past ones, newest tips, questions with their answers', () => {
    const g = groupCityPosts([
      p({ id: 'p2', kind: 'place', title: 'Zeta Store' }), p({ id: 'p1', kind: 'place', title: 'Alpha Kitchen' }),
      p({ id: 'e2', kind: 'event', title: 'Later', details: { date: '2027-01-05' } }),
      p({ id: 'e1', kind: 'event', title: 'Sooner', details: { date: '2026-12-20' } }),
      p({ id: 'e0', kind: 'event', title: 'Gone', details: { date: '2026-11-01' } }),
      p({ id: 't1', createdAt: 5 }), p({ id: 't2', createdAt: 9 }),
      p({ id: 'q1', kind: 'question', createdAt: 3 }),
      p({ id: 'a2', kind: 'answer', parentId: 'q1', createdAt: 8 }), p({ id: 'a1', kind: 'answer', parentId: 'q1', createdAt: 4 }),
      p({ id: 'a9', kind: 'answer', parentId: 'missing' }),
    ], TODAY);
    expect(g.places.map((x) => x.id)).toEqual(['p1', 'p2']);
    expect(g.events.map((x) => x.id)).toEqual(['e1', 'e2']);
    expect(g.tips.map((x) => x.id)).toEqual(['t2', 't1']);
    expect(g.questions.map((q) => [q.id, q.answers.map((a) => a.id)])).toEqual([['q1', ['a1', 'a2']]]);
  });
});

describe('small helpers', () => {
  test('what a post is called in a list or a notification', () => {
    expect(postHeadline({ kind: 'place', title: 'Alpha Kitchen', body: '' })).toBe('Alpha Kitchen');
    expect(postHeadline({ kind: 'tip', title: '', body: 'x'.repeat(100) })).toBe(`${'x'.repeat(60)}…`);
    expect(postHeadline({ kind: 'question', title: '', body: 'Short one?' })).toBe('Short one?');
  });
  test('the address of the form', () => {
    expect(postFormHref('doha', 'place')).toBe('/city/doha/post?kind=place');
    expect(postFormHref('doha', 'answer', 'q 1')).toBe('/city/doha/post?kind=answer&to=q%201');
  });
  test('only the cities abroad take posts', () => {
    expect(canPostToCity('doha')).toBe(true);
    expect(canPostToCity('kathmandu')).toBe(false);
    expect(canPostToCity('nowhere')).toBe(false);
  });
});
