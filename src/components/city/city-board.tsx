'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PLACE_CATEGORIES, groupCityPosts, kathmanduToday, postFormHref, type CityBoard as Board, type CityPost } from '@/lib/city-posts';
import './board.css';

const EXTERNAL = { target: '_blank', rel: 'nofollow ugc noopener noreferrer' } as const;

function eventDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

const By = ({ post }: { post: CityPost }) => <p className="cb-by">From {post.by}</p>;

/**
 * What members have posted for a city abroad, and the links to add more.
 * The posts are fetched fresh in the browser, so one that is withdrawn or
 * taken down is gone on the next visit even though the page is cached.
 */
export function CityBoard({ slug, city }: { slug: string; city: string }) {
  const [board, setBoard] = useState<Board | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/city-posts?city=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : { posts: [] }))
      .then((d) => { if (live) setBoard(groupCityPosts((d as { posts?: CityPost[] }).posts ?? [], (d as { today?: string }).today ?? kathmanduToday())); })
      .catch(() => { if (live) setBoard(groupCityPosts([], kathmanduToday())); });
    return () => { live = false; };
  }, [slug]);

  const empty = (text: string) => <p className="cb-empty">{board ? text : 'Loading…'}</p>;

  return (
    <section id="board" aria-labelledby="board-h">
      <h2 id="board-h" className="t-eyebrow">From Nepalis in {city}</h2>
      <p className="cb-lead">
        Places, events, tips and questions from members who know {city}. Sign in to add yours: each post is read by
        OnNepal before it appears here.
      </p>

      <div className="cb-grid">
        <div className="cb-group">
          <div className="cb-head">
            <h3 className="t-display">Places</h3>
            <Link className="cb-add" href={postFormHref(slug, 'place')}>Add a place</Link>
          </div>
          {board && board.places.length > 0 ? (
            <ul className="cb-list">
              {board.places.map((p) => (
                <li key={p.id}>
                  <p className="cb-name">{p.details.link ? <a href={p.details.link} {...EXTERNAL}>{p.title}</a> : p.title}</p>
                  <p className="cb-sub">
                    {p.details.category ? PLACE_CATEGORIES[p.details.category] ?? '' : ''}
                    {p.details.category && p.details.address ? ', ' : ''}{p.details.address}
                  </p>
                  {p.body && <p className="cb-text">{p.body}</p>}
                  <By post={p} />
                </li>
              ))}
            </ul>
          ) : empty(`No places yet. Know a Nepali restaurant, shop, temple or association in ${city}?`)}
        </div>

        <div className="cb-group">
          <div className="cb-head">
            <h3 className="t-display">Events</h3>
            <Link className="cb-add" href={postFormHref(slug, 'event')}>Add an event</Link>
          </div>
          {board && board.events.length > 0 ? (
            <ul className="cb-list">
              {board.events.map((e) => (
                <li key={e.id}>
                  <p className="cb-sub">{eventDay(e.details.date!)}{e.details.time ? `, ${e.details.time}` : ''}</p>
                  <p className="cb-name">{e.title}</p>
                  {e.details.venue && <p className="cb-sub">{e.details.venue}</p>}
                  {e.body && <p className="cb-text">{e.body}</p>}
                  {e.details.link && <p><a className="cb-more" href={e.details.link} {...EXTERNAL}>More about this event</a></p>}
                  <By post={e} />
                </li>
              ))}
            </ul>
          ) : empty('No coming events. Dashain, Tihar or Teej gathering, a community meeting, a football match?')}
        </div>

        <div className="cb-group">
          <div className="cb-head">
            <h3 className="t-display">Tips</h3>
            <Link className="cb-add" href={postFormHref(slug, 'tip')}>Add a tip</Link>
          </div>
          {board && board.tips.length > 0 ? (
            <ul className="cb-list">
              {board.tips.map((t) => (
                <li key={t.id}>
                  <p className="cb-text">{t.body}</p>
                  <By post={t} />
                </li>
              ))}
            </ul>
          ) : empty(`No tips yet. What do you wish someone had told you when you arrived in ${city}?`)}
        </div>

        <div className="cb-group">
          <div className="cb-head">
            <h3 className="t-display">Questions</h3>
            <Link className="cb-add" href={postFormHref(slug, 'question')}>Ask a question</Link>
          </div>
          {board && board.questions.length > 0 ? (
            <ul className="cb-list">
              {board.questions.map((q) => (
                <li key={q.id}>
                  <p className="cb-name cb-text">{q.body}</p>
                  <By post={q} />
                  {q.answers.length > 0 && (
                    <div className="cb-answers">
                      {q.answers.map((a) => (
                        <div key={a.id}>
                          <p className="cb-text">{a.body}</p>
                          <By post={a} />
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="cb-by"><Link className="cb-more" href={postFormHref(slug, 'answer', q.id)}>Answer this</Link></p>
                </li>
              ))}
            </ul>
          ) : empty(`No questions yet. Ask other Nepalis in ${city}.`)}
        </div>
      </div>

      <p className="cb-foot">
        These are members&rsquo; own words. OnNepal reads each post before it appears but has not visited the places
        or checked the events, and is not responsible for them. Links lead to other sites.
      </p>
    </section>
  );
}
