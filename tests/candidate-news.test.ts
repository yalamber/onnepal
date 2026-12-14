import { describe, expect, test } from 'vitest';
import { cleanNews, pageMeta, plain, publicUrl, siteOf } from '@/lib/candidate-news';

describe('candidate news links', () => {
  test('only public web addresses', () => {
    for (const ok of ['https://kathmandupost.com/politics/2026/03/06/x', 'http://www.onlinekhabar.com/2026/03/1', 'https://ekantipur.com/news/2026/03/06/x?ref=a#top']) expect(publicUrl(ok), ok).not.toBeNull();
    for (const bad of ['javascript:alert(1)', 'ftp://a.com/x', 'https://localhost/x', 'http://127.0.0.1/', 'http://10.0.0.1/', 'https://[::1]/', 'https://user:pw@a.com/', 'https://router.lan/', 'https://a.com:8080/', 'notaurl', 'https://intranet/', 'https://localhost./x', 'https://router.lan./']) expect(publicUrl(bad), bad).toBeNull();
    expect(publicUrl('https://a.com/x#frag')!.toString()).toBe('https://a.com/x');
    expect(siteOf(publicUrl('https://www.kathmandupost.com/a')!)).toBe('kathmandupost.com');
  });

  test('a link needs a headline; text is kept plain and short', () => {
    expect(cleanNews({ url: 'https://a.com/x', title: 'short' }).ok).toBe(false);
    const r = cleanNews({ url: 'https://a.com/x', title: ' <b>Candidate files</b>‮ nomination ', description: 'x'.repeat(400) });
    expect(r.ok && r.value.title).toBe('Candidate files nomination');
    expect(r.ok && r.value.description.length).toBe(300);
    expect(r.ok && r.value.site).toBe('a.com');
    expect(plain(undefined, 10)).toBe('');
  });

  test('reads what a page says about itself', () => {
    const html = `<html><head><title>Site | Fallback</title>
      <meta name="description" content="Plain description">
      <meta property="og:title" content="Nepali &amp; English &#x201C;headline&#x201D;" />
      <meta content='OG description here' property='og:description'></head><body>…</body></html>`;
    expect(pageMeta(html)).toEqual({ title: 'Nepali & English “headline”', description: 'OG description here' });
    expect(pageMeta('<title>Only a title</title><meta name="description" content="d">')).toEqual({ title: 'Only a title', description: 'd' });
    expect(pageMeta('<p>nothing</p>')).toEqual({ title: '', description: '' });
  });
});
