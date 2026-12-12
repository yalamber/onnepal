'use client';

import { useEffect, useState } from 'react';
import { clockParts, timeLabel } from '@/lib/nepal-time';

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function text(tz: string, at: Date, seconds: boolean): string {
  const c = clockParts(tz, at);
  if (!seconds) return timeLabel(c.hour, c.minute);
  const h12 = c.hour % 12 === 0 ? 12 : c.hour % 12;
  const two = (n: number) => String(n).padStart(2, '0');
  return `${h12}:${two(c.minute)}:${two(c.second)} ${c.hour < 12 ? 'am' : 'pm'}`;
}

/**
 * A clock for a time zone that keeps time in the browser. The server sends the
 * time it rendered at (`initial`, in milliseconds), so the page reads right
 * without scripts and the first paint matches; then it ticks.
 */
export function LiveClock({ tz, initial, seconds = false, day = false }: { tz: string; initial: number; seconds?: boolean; day?: boolean }) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, seconds ? 1000 : 15_000);
    return () => clearInterval(id);
  }, [seconds]);
  const at = new Date(now);
  return (
    <time dateTime={at.toISOString()} suppressHydrationWarning>
      {text(tz, at, seconds)}
      {day && <span className="tm-day" suppressHydrationWarning> {WEEKDAY[clockParts(tz, at).weekday]}</span>}
    </time>
  );
}
