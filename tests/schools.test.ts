import { describe, expect, test } from 'vitest';
import { PROVINCE_ORDER, SCHOOLS, districtSchools, girlsShare, latestSchoolYear, privateShare } from '@/lib/schools';
import { DISTRICTS } from '@/lib/districts';
import { datasetTable } from '@/lib/data-csv';

describe('schools', () => {
  test('agrees with the reports where it can be checked', () => {
    const y2078 = SCHOOLS.years.find((y) => y.bs === 2078)!;
    expect(y2078.places.Nepal.schools).toEqual({ community: 27_890, institutional: 6_926, total: 34_816 });
    // The 2082 report's own figures for the year before.
    const y2081 = SCHOOLS.years.find((y) => y.bs === 2081)!;
    expect(y2081.places.Nepal.schools.total).toBe(35_447);
    expect(y2081.places.Nepal.students.secondary.total).toBe(1_663_740);
    expect(latestSchoolYear().bs).toBe(2082);
    expect(SCHOOLS.years.map((y) => y.bs)).not.toContain(2076);
  });

  test('the provinces add up to the country, every year', () => {
    for (const y of SCHOOLS.years) {
      expect(PROVINCE_ORDER.reduce((s, p) => s + (y.places[p].schools.total ?? 0), 0), String(y.bs)).toBe(y.places.Nepal.schools.total);
      expect(PROVINCE_ORDER.reduce((s, p) => s + (y.places[p].students.basic.total ?? 0), 0), String(y.bs)).toBe(y.places.Nepal.students.basic.total);
    }
  });

  test('every district has its schools, under its own name, adding up to the country', () => {
    for (const d of DISTRICTS) expect(districtSchools(d.name), d.name).toBeTruthy();
    expect(SCHOOLS.districts.reduce((s, d) => s + d.schools, 0)).toBe(34_816);
    for (const d of SCHOOLS.districts) expect(d.community + d.institutional, d.district).toBe(d.schools);
  });

  test('shares', () => {
    expect(girlsShare({ girls: 1, boys: 3, total: 4 })).toBe(25);
    expect(girlsShare({ girls: null, boys: 3, total: 4 })).toBeNull();
    expect(privateShare(SCHOOLS.years[0].places.Nepal)).toBe(18);
  });

  test('both tables go to CSV with their notes', () => {
    const data = { note: 'n', gaps: 'g', asPrinted: 'a', changes: 'c', ...SCHOOLS };
    expect(datasetTable('schools', 'provinces', data)!.rows.length).toBe(SCHOOLS.years.length * 8);
    expect(datasetTable('schools', 'districts', data)!.rows.length).toBe(77);
  });
});
