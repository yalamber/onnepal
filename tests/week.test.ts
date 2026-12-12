import { describe, expect, test } from 'vitest';
import { addDays, changeWords, dayShort, dayWords, meanOver, shortChange, weekChange } from '@/lib/week';

const series = (start: string, values: Array<number | null>) => values.flatMap((v, i) => (v == null ? [] : [{ day: addDays(start, i), value: v }]));

describe('days', () => {
  test('adding days crosses months and years', () => {
    expect(addDays('2026-12-28', 5)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  test('a day in words', () => {
    expect(dayWords('2026-12-05')).toBe('5 December');
  });
});

describe('a week\'s change', () => {
  const today = '2026-12-12';
  test('the latest figure against the one seven days before it', () => {
    const points = series('2026-12-01', [150, 150.2, 150.4, 150.1, 150.21, 149.9, 149.5, 149.2, 148.9, 148.36, 148.73, 148.18]);
    expect(weekChange(points, today)).toEqual({ latest: { day: '2026-12-12', value: 148.18 }, earlier: { day: '2026-12-05', value: 150.21 }, change: -2.03, pct: -1.35 });
  });
  test('no figure exactly seven days before: the nearest earlier one, up to ten days back', () => {
    const points = [{ day: '2026-12-03', value: 100 }, { day: '2026-12-12', value: 110 }];
    expect(weekChange(points, today)).toMatchObject({ earlier: { day: '2026-12-03' }, change: 10, pct: 10 });
    expect(weekChange([{ day: '2026-12-01', value: 100 }, { day: '2026-12-12', value: 110 }], today)).toBeNull();
  });
  test('the latest figure may be a day or two old (a weekend), but not older', () => {
    const points = [{ day: '2026-12-03', value: 100 }, { day: '2026-12-10', value: 104 }];
    expect(weekChange(points, today)).toMatchObject({ latest: { day: '2026-12-10' }, earlier: { day: '2026-12-03' }, change: 4 });
    expect(weekChange([{ day: '2026-11-25', value: 100 }, { day: '2026-12-02', value: 104 }], today)).toBeNull();
  });
  test('too little history is no change, not a change over fewer days', () => {
    expect(weekChange(series('2026-12-08', [65, 65, 65, 65, 65]), today)).toBeNull();
    expect(weekChange([], today)).toBeNull();
    expect(weekChange([{ day: '2026-12-12', value: 1 }], today)).toBeNull();
  });
  test('figures dated after today are not used', () => {
    const points = [{ day: '2026-12-05', value: 100 }, { day: '2026-12-12', value: 110 }, { day: '2026-12-13', value: 999 }];
    expect(weekChange(points, today)).toMatchObject({ latest: { day: '2026-12-12', value: 110 } });
  });
  test('a change from zero has no percentage', () => {
    expect(weekChange([{ day: '2026-12-05', value: 0 }, { day: '2026-12-12', value: 4 }], today)).toMatchObject({ change: 4, pct: null });
  });
  test('the order the points arrive in does not matter', () => {
    const points = [{ day: '2026-12-12', value: 110 }, { day: '2026-12-05', value: 100 }];
    expect(weekChange(points, today)).toMatchObject({ change: 10 });
  });
});

describe('an average over a week', () => {
  test('the mean of the days there are, when there are at least five of the seven', () => {
    const points = series('2026-12-06', [170, 172, 168, 175, 168, 171, null]);
    expect(meanOver(points, '2026-12-06', '2026-12-12')).toEqual({ mean: 170.67, days: 6 });
    expect(meanOver(series('2026-12-06', [170, 172, 168, 175]), '2026-12-06', '2026-12-12')).toBeNull();
  });
  test('only the days asked for', () => {
    const points = series('2026-11-29', [100, 100, 100, 100, 100, 100, 100, 200, 200, 200, 200, 200, 200, 200]);
    expect(meanOver(points, '2026-11-29', '2026-12-05')).toEqual({ mean: 100, days: 7 });
    expect(meanOver(points, '2026-12-06', '2026-12-12')).toEqual({ mean: 200, days: 7 });
  });
});

describe('in words', () => {
  const money = (n: number) => `रू ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  test('up, down or unchanged, with the amount and the share', () => {
    expect(changeWords({ change: -2.03, pct: -1.35 }, money)).toBe('down रू 2.03 (1.4%)');
    expect(changeWords({ change: 7300, pct: 2.94 }, money)).toBe('up रू 7,300 (2.9%)');
    expect(changeWords({ change: 0, pct: 0 }, money)).toBe('unchanged');
    expect(changeWords({ change: 4, pct: null }, money)).toBe('up रू 4');
  });
  test('a change too small to show is "unchanged", not "up 0"', () => {
    expect(changeWords({ change: 0.001, pct: 0 }, money)).toBe('unchanged');
  });
});

describe('for a narrow place', () => {
  const c = (change: number, pct: number | null) => ({ latest: { day: '2026-12-12', value: 148.18 }, earlier: { day: '2026-12-05', value: 149.06 }, change, pct });
  test('a short day', () => {
    expect(dayShort('2026-12-05')).toBe('5 Dec');
  });
  test('which way, by how much, and since when', () => {
    expect(shortChange(c(-0.88, -0.59))).toBe('down 0.6% since 5 Dec');
    expect(shortChange(c(7300, 2.94))).toBe('up 2.9% since 5 Dec');
    expect(shortChange(c(0, 0))).toBe('unchanged since 5 Dec');
    expect(shortChange(c(0.01, 0.01))).toBe('unchanged since 5 Dec');
  });
  test('nothing to say without a change or a percentage', () => {
    expect(shortChange(null)).toBeNull();
    expect(shortChange(c(4, null))).toBeNull();
  });
});
