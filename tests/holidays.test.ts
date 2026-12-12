import { describe, expect, it } from 'vitest';
import { GAZETTE_SATURDAYS, HOLIDAYS, HOLIDAYS_YEAR, OBSERVANCES, datedHolidays, daysOffForEveryone, holidaysByDay, nextHoliday, undatedHolidays } from '@/lib/holidays';
import { BS_MONTHS, bsToAd, daysInBsMonth, weekdayOf } from '@/lib/calendar/bs';

describe('the notice and the calendar agree', () => {
  it('on every Saturday of the year, month by month', () => {
    // Clause 1 of the notice prints each month's Saturdays. If a month length in our table were
    // wrong, every Saturday after it would be off.
    GAZETTE_SATURDAYS.forEach((days, month) => {
      const ours: number[] = [];
      for (let d = 1; d <= daysInBsMonth(HOLIDAYS_YEAR, month)!; d++) if (weekdayOf(bsToAd(HOLIDAYS_YEAR, month, d)!) === 6) ours.push(d);
      expect(ours, BS_MONTHS[month].en).toEqual(days);
    });
  });

  it('on the weekday of every holiday the notice dates', () => {
    for (const h of HOLIDAYS) {
      if (h.month == null) { expect(h.day, h.id).toBeNull(); expect(h.weekday, h.id).toBeUndefined(); continue; }
      const ad = bsToAd(HOLIDAYS_YEAR, h.month, h.day!);
      expect(ad, h.id).not.toBeNull();
      expect(weekdayOf(ad!), `${h.id}: ${h.day} ${BS_MONTHS[h.month].en} is ${ad}`).toBe(h.weekday);
    }
    for (const o of OBSERVANCES) expect(weekdayOf(bsToAd(HOLIDAYS_YEAR, o.month, o.day)!), o.name).toBe(o.weekday);
  });

  it('on the Gregorian dates the notice itself mentions', () => {
    const at = (id: string) => datedHolidays().find((h) => h.id === id)!;
    expect(at('labour-day').start).toBe('2026-05-01');
    expect(at('christmas').start).toBe('2026-12-25');
    expect(at('disability-day').start).toBe('2026-12-03');
    expect(at('womens-day').start).toBe('2027-03-08');
  });
});

describe('the table', () => {
  it('has each holiday once, named in both scripts, with its clause', () => {
    expect(new Set(HOLIDAYS.map((h) => h.id)).size).toBe(HOLIDAYS.length);
    for (const h of HOLIDAYS) {
      expect(h.name.length, h.id).toBeGreaterThan(2);
      expect(h.ne, h.id).toMatch(/[ऀ-ॿ]/);
      expect(h.clause, h.id).toMatch(/^\d/);
      if (h.for !== 'all' || h.area) expect(h.who, h.id).toBeTruthy();
      if (h.month == null) expect(h.note, h.id).toMatch(/no date/);
    }
  });

  it('runs Dashain for seven days and Tihar for five, as the notice says', () => {
    const dashain = datedHolidays().find((h) => h.id === 'dashain')!;
    expect([dashain.start, dashain.end]).toEqual(['2026-10-17', '2026-10-23']); // 31 Asoj (Saturday) to 6 Kartik (Friday)
    expect(weekdayOf(dashain.end)).toBe(5);
    const tihar = datedHolidays().find((h) => h.id === 'tihar')!;
    expect([tihar.start, tihar.end]).toEqual(['2026-11-08', '2026-11-12']); // 22 Kartik (Sunday) to 26 Kartik (Thursday)
    expect(weekdayOf(tihar.end)).toBe(4);
  });

  it('counts the days off a person gets: 32, four of them Saturdays', () => {
    // 20 single days (two share 1 May, so 19 dates) + Dashain 7 + Tihar 5 + one day of Holi.
    expect(daysOffForEveryone()).toEqual({ days: 32, saturdays: 4 });
  });

  it('makes Holi a holiday for everyone, on one of two days by district', () => {
    for (const id of ['fagu-purnima-hills', 'fagu-purnima-tarai']) expect(HOLIDAYS.find((h) => h.id === id)).toMatchObject({ for: 'all', group: 'fagu-purnima' });
  });

  it('gives Holi a day in the hills and the next in the Tarai', () => {
    const hills = datedHolidays().find((h) => h.id === 'fagu-purnima-hills')!;
    const tarai = datedHolidays().find((h) => h.id === 'fagu-purnima-tarai')!;
    expect(hills.start).toBe('2027-03-21');
    expect(tarai.start).toBe('2027-03-22');
    expect(tarai.who!.split(',').length + 1).toBe(21); // "…, Kailali and Kanchanpur": 21 districts
  });

  it('leaves without a date the six the notice leaves without one', () => {
    expect(undatedHolidays().map((h) => h.id).sort()).toEqual(['bhoto-jatra', 'eid-ul-adha', 'eid-ul-fitr', 'guru-nanak-jayanti', 'mohammad-jayanti', 'siruwa-pawani']);
  });

  it('is in date order, all inside the year', () => {
    const list = datedHolidays();
    expect(list.map((h) => h.start)).toEqual([...list.map((h) => h.start)].sort());
    expect(list[0]).toMatchObject({ id: 'new-year', start: '2026-04-14' });
    expect(list.at(-1)).toMatchObject({ id: 'ghode-jatra', start: '2027-04-06' });
  });
});

describe('holidaysByDay', () => {
  const map = holidaysByDay();

  it('marks every day of a longer holiday', () => {
    for (const d of ['2026-10-17', '2026-10-20', '2026-10-23']) expect(map.get(d)?.map((h) => h.id), d).toContain('dashain');
    expect(map.get('2026-10-24')).toBeUndefined();
    expect(map.get('2026-10-16')).toBeUndefined();
  });

  it('puts two holidays on one day where they fall together', () => {
    expect(map.get('2026-05-01')!.map((h) => h.id).sort()).toEqual(['chandi-purnima', 'labour-day']);
    expect(map.get('2026-11-11')!.map((h) => h.id).sort()).toEqual(['falgunanda-jayanti', 'tihar']);
  });
});

describe('nextHoliday', () => {
  it('finds the next day off for everyone, or one still running', () => {
    expect(nextHoliday('2026-12-12')!.id).toBe('udhauli');       // 24 December; 3 December was for some only
    expect(nextHoliday('2026-10-19')!.id).toBe('dashain');       // in the middle of it
    expect(nextHoliday('2027-04-10')).toBeNull();                // the year's list has run out
  });

  it('counts Holi, which is for everyone, and skips holidays that are only for some', () => {
    expect(nextHoliday('2027-03-10')!.id).toBe('fagu-purnima-hills');
    expect(nextHoliday('2027-03-22')!.id).toBe('fagu-purnima-tarai');
    // After Holi the only dated day left is Ghode Jatra, for the Kathmandu Valley.
    expect(nextHoliday('2027-03-23')).toBeNull();
  });
});

describe('holidaysIcs', () => {
  it('writes one all-day entry per holiday, a longer one across its days, and says who it is for', async () => {
    const { holidaysIcs } = await import('@/lib/holidays-ics');
    const ics = holidaysIcs(datedHolidays(), HOLIDAYS_YEAR, new Date('2026-12-12T06:00:00Z'));
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(datedHolidays().length);
    expect(lines).toContain('UID:holiday-dashain-2083@onnepal.com');
    const at = lines.indexOf('UID:holiday-dashain-2083@onnepal.com');
    expect(lines.slice(at, at + 4)).toEqual(expect.arrayContaining(['DTSTART;VALUE=DATE:20261017', 'DTEND;VALUE=DATE:20261024']));
    expect(lines).toContain('SUMMARY:Haritalika (Teej)\\; holiday for some');
    expect(lines).toContain('X-WR-CALNAME:Public holidays in Nepal 2083 BS');
    // Long lines are folded; unfold before reading a sentence.
    expect(ics.replace(/\r\n /g, '')).toContain('A holiday for: Women employees.');
    for (const l of lines) expect(new TextEncoder().encode(l).length, l).toBeLessThanOrEqual(75);
  });
});
