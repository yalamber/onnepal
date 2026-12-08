import { describe, test, expect } from 'vitest';
import { historyKeyForStaple } from '@/lib/db/queries/open-data';
import { kathmanduDayIso } from '@/lib/festivals';

describe('historyKeyForStaple', () => {
  test('slugifies English staple names', () => {
    expect(historyKeyForStaple('Tomato (big)')).toBe('veg:tomato-big');
    expect(historyKeyForStaple('Potato (red)')).toBe('veg:potato-red');
    expect(historyKeyForStaple('Chili (green)')).toBe('veg:chili-green');
  });
});

describe('kathmanduDayIso pinning', () => {
  test('UTC evening is the next Kathmandu day', () => {
    expect(kathmanduDayIso(new Date('2026-12-08T20:00:00Z'))).toBe('2026-12-09');
    expect(kathmanduDayIso(new Date('2026-12-08T06:00:00Z'))).toBe('2026-12-08');
  });
});
