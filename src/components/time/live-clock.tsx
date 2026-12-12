'use client';

import { useEffect, useRef, useState } from 'react';
import { NEPAL_TZ, clockParts, diffFromNepal, timeLabel } from '@/lib/nepal-time';

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function text(tz: string, at: Date, seconds: boolean): string {
  const c = clockParts(tz, at);
  if (!seconds) return timeLabel(c.hour, c.minute);
  const h12 = c.hour % 12 === 0 ? 12 : c.hour % 12;
  const two = (n: number) => String(n).padStart(2, '0');
  return `${h12}:${two(c.minute)}:${two(c.second)} ${c.hour < 12 ? 'am' : 'pm'}`;
}

/**
 * A clock for a time zone. The server renders the time it was at (`initial`,
 * in milliseconds), so the page reads right without scripts; from then on the
 * clock is the device's own, which keeps running through sleep and is why the
 * page says so. It ticks on the second or the minute itself, so every clock
 * on a page turns together, and again at once when the tab is looked at.
 */
export function LiveClock({ tz, initial, seconds = false, day = false }: { tz: string; initial: number; seconds?: boolean; day?: boolean }) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const step = seconds ? 1000 : 60_000;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      id = setTimeout(tick, step - (Date.now() % step) + 20);
    };
    tick();
    const onShow = () => { if (!document.hidden) { clearTimeout(id); tick(); } };
    document.addEventListener('visibilitychange', onShow);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', onShow); };
  }, [seconds]);
  const at = new Date(now);
  return (
    <time dateTime={at.toISOString()} suppressHydrationWarning>
      {text(tz, at, seconds)}
      {day && <span className="tm-day" suppressHydrationWarning> {WEEKDAY[clockParts(tz, at).weekday]}</span>}
    </time>
  );
}

/**
 * The words around the clocks (the date, how far apart two places are, the
 * hours to call) are written by the server. When the day turns in Nepal, or a
 * place moves its clocks, they are out of date: load the page again. It is
 * the device's own reading that is watched for a change, so a device whose
 * clock is wrong does not reload for ever.
 */
export function RefreshWhenStale({ tz }: { tz?: string }) {
  const first = useRef<string | null>(null);
  useEffect(() => {
    const reading = () => { const at = new Date(); return `${clockParts(NEPAL_TZ, at).date}|${tz ? diffFromNepal(tz, at) : ''}`; };
    first.current = reading();
    const check = () => { if (!document.hidden && first.current !== null && reading() !== first.current) window.location.reload(); };
    const id = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check); };
  }, [tz]);
  return null;
}
