import { describe, it, expect } from 'vitest';
import { breaks, classLabels, classOf, csvCell, guessColumns, isMatch, joinTable, matchDistrict, palette, parseNumber, parseTable, projector } from '@/lib/data-join';

const slug = (s: string) => { const m = matchDistrict(s); return isMatch(m) ? m.slug : null; };

describe('matching district names', () => {
  it('takes the spellings published tables use, in English and Nepali', () => {
    expect(slug('Chitwan')).toBe('chitawan');
    expect(slug('CHITAWAN DISTRICT')).toBe('chitawan');
    expect(slug('Kavrepalanchowk')).toBe('kabhrepalanchok');
    expect(slug('Kavre')).toBe('kabhrepalanchok');
    expect(slug('Sindhupalchowk')).toBe('sindhupalchok');
    expect(slug('Tanahun')).toBe('tanahu');
    expect(slug('Kapilvastu')).toBe('kapilbastu');
    expect(slug('काठमाडौं जिल्ला')).toBe('kathmandu');
    expect(slug('स्याङ्जा')).toBe('syangja');
    expect(slug('Rukum (East)')).toBe('rukum-east');
    expect(slug('Nawalparasi (Bardaghat Susta West)')).toBe('nawalparasi-west');
    expect(slug('Nawalpur')).toBe('nawalparasi-east');
  });

  it('takes one letter off a long name, and says so; leaves anything further unmatched with a suggestion', () => {
    expect(matchDistrict('Dhankutta')).toMatchObject({ slug: 'dhankuta', how: 'close' });
    expect(matchDistrict('Bhaktapure')).toMatchObject({ slug: 'bhaktapur', how: 'close' });
    // Short names are too close to each other to guess: Bara, Parsa, Dang, Doti, Mugu.
    expect(isMatch(matchDistrict('Barra'))).toBe(false);
    expect(matchDistrict('Dhankutaaaa')).toMatchObject({ reason: 'unknown' });
    expect(matchDistrict('Sindupalchok')).toMatchObject({ slug: 'sindhupalchok', how: 'close' });
  });

  it('will not choose a half of a split district, nor read empty cells', () => {
    expect(matchDistrict('Nawalparasi')).toEqual({ reason: 'split' });
    expect(matchDistrict('Rukum')).toEqual({ reason: 'split' });
    expect(matchDistrict('  ')).toEqual({ reason: 'empty' });
    expect(matchDistrict('Total')).toEqual({ reason: 'total' });
    expect(matchDistrict('जम्मा')).toEqual({ reason: 'total' });
    expect(matchDistrict('Gandaki Province')).toEqual({ reason: 'total' });
    expect(matchDistrict('Province 1')).toEqual({ reason: 'total' });
    // No far-fetched suggestion: "Xyzabc" is no district's near miss.
    expect(matchDistrict('Xyzabc')).toEqual({ reason: 'unknown' });
    // Dhanusa is nearly as close: suggested, not taken.
    expect(matchDistrict('Dhakuta')).toMatchObject({ reason: 'unknown', suggestion: { slug: 'dhankuta' } });
    expect(matchDistrict('Dhakkutta')).toMatchObject({ reason: 'unknown', suggestion: { slug: 'dhankuta' } });
  });
});

describe('reading a table', () => {
  it('reads commas, quotes, tabs, semicolons, a byte-order mark and Windows line ends', () => {
    expect(parseTable('﻿District,Value\r\n"Kaski, Pokhara",1\r\nJhapa,2\r\n')).toEqual([['District', 'Value'], ['Kaski, Pokhara', '1'], ['Jhapa', '2']]);
    expect(parseTable('a\tb\nc\td')).toEqual([['a', 'b'], ['c', 'd']]);
    expect(parseTable('a;b\n"say ""hi""";2')).toEqual([['a', 'b'], ['say "hi"', '2']]);
  });

  it('reads numbers as tables write them', () => {
    expect(parseNumber('1,234.5')).toBe(1234.5);
    expect(parseNumber('12 345')).toBe(12345);
    expect(parseNumber('४५.५')).toBe(45.5);
    expect(parseNumber('62%')).toBe(62);
    expect(parseNumber('-3')).toBe(-3);
    expect(parseNumber('n/a')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });

  it('finds the district column and the number columns', () => {
    const rows = parseTable('Province,District,Households,Literacy %,Note\nGandaki,Kaski,150000,82.4,x\nKoshi,Jhapa,200000,79.1,y\nBagmati,Kathmandu,500000,86,z');
    expect(guessColumns(rows)).toEqual({ name: 1, values: [2, 3] });
    // A serial-number column is skipped, by its heading or by counting 1, 2, 3.
    expect(guessColumns(parseTable('S.N.\tजिल्ला\tRate\n1\tKaski\t80\n2\tJhapa\t70\n3\tDang\t60')).values).toEqual([2]);
    expect(guessColumns(parseTable('Row,District,Rate\n1,Kaski,80\n2,Jhapa,70\n3,Dang,60')).values).toEqual([2]);
  });

  it('joins each row to its district, and lists what it could not use, by spreadsheet line', () => {
    const rows = parseTable('District,Value\nChitwan,10\nNawalparasi,5\nKaski,\nTotal,99\nchitawan,11\nDhankutta,3');
    const j = joinTable(rows, 0, 1);
    expect(j.rows.map((r) => [r.slug, r.value, r.how])).toEqual([['chitawan', 10, 'name'], ['dhankuta', 3, 'close']]);
    expect(j.unmatched.map((u) => [u.given, u.line, u.reason])).toEqual([['Nawalparasi', 3, 'split']]);
    expect(j.totals).toEqual(['Total']);
    expect(j.noValue).toEqual([{ given: 'Kaski', line: 4 }]);
    expect(j.repeated).toEqual(['Chitawan']);
  });
});

describe('colours and the legend', () => {
  it('splits values into classes of about equal counts, or equal widths', () => {
    const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(breaks(v, 5, 'quantile')).toEqual([3, 5, 7, 9]);
    expect(breaks(v, 3, 'equal')).toEqual([4, 7]);
    expect(breaks([5, 5, 5, 5], 4, 'quantile')).toEqual([]);
    expect(classOf(2, [3, 5])).toBe(0);
    expect(classOf(3, [3, 5])).toBe(1);
    expect(classOf(9, [3, 5])).toBe(2);
  });

  it('labels each class so that every value has exactly one', () => {
    expect(classLabels([3, 5])).toEqual(['under 3', '3 to under 5', '5 and over']);
    expect(classLabels([1250.4, 99000])).toEqual(['under 1,250', '1,250 to under 99,000', '99,000 and over']);
  });

  it('uses one hue, light to dark', () => {
    expect(palette(3)).toEqual(['#e3f0f1', '#4b9fad', '#0a4a5e']);
    expect(palette(6)).toHaveLength(6);
  });
});

describe('drawing and files', () => {
  it('puts Nepal in the box it is drawn in', () => {
    const p = projector(800);
    const [x0, y0] = p.at(80.05, 30.45);
    const [x1, y1] = p.at(88.21, 26.34);
    expect([x0, y0]).toEqual([0, 0]);
    expect(Math.round(x1)).toBe(800);
    expect(Math.round(y1)).toBe(p.height);
  });

  it('writes cells a spreadsheet will not run as formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('Kaski, Pokhara')).toBe('"Kaski, Pokhara"');
    expect(csvCell(-3)).toBe('-3');
    expect(csvCell('-0.5')).toBe('-0.5');
    expect(csvCell('-cmd')).toBe("'-cmd");
  });
});

describe('review fixes', () => {
  it('never puts a value in the wrong district by a near miss', () => {
    expect(isMatch(matchDistrict('डोल्खा'))).toBe(false); // Dolakha, one vowel sign from Dolpa
    expect(isMatch(matchDistrict('Marang'))).toBe(false); // Manang or Morang
    for (const t of ['Kathmandu-1', 'Lalitpur 3', 'Jhapa-5', 'Rolpa1']) expect(isMatch(matchDistrict(t)), t).toBe(false);
  });

  it('agrees on the two ways Nepali writes a nasal', () => {
    for (const [given, want] of [['कंचनपुर', 'kanchanpur'], ['धादिंग', 'dhading'], ['दांग', 'dang'], ['मोरंग', 'morang'],
      ['सिंधुपाल्चोक', 'sindhupalchok'], ['ताप्लेजुङ्ग', 'taplejung'], ['बझांग', 'bajhang'], ['अर्घाखाँची', 'arghakhanchi']] as const) {
      expect(slug(given), given).toBe(want);
    }
  });

  it('reads decimal commas where a column uses them, and never misreads a number tenfold', () => {
    expect(parseNumber('12,5', ',')).toBe(12.5);
    expect(parseNumber('1.234,5', ',')).toBe(1234.5);
    expect(parseNumber('12,5')).toBeNull();
    expect(parseNumber('1.234')).toBe(1.234);
    expect(parseNumber('12,34,567')).toBe(1234567);
    expect(parseNumber('1,234,567.8')).toBe(1234567.8);
    expect(parseNumber('1,23')).toBeNull();
    const j = joinTable(parseTable('District;Rate\nKaski;12,5\nJhapa;9,25'), 0, 1);
    expect(j.rows.map((r) => r.value)).toEqual([12.5, 9.25]);
  });

  it('draws one class in a colour, not black, and labels close bounds apart', () => {
    expect(palette(1)).toEqual(['#4b9fad']);
    expect(new Set(classLabels([10.04, 10.08, 10.12])).size).toBe(4);
    expect(classLabels([0.0012, 0.0016])).toEqual(['under 0.0012', '0.0012 to under 0.0016', '0.0016 and over']);
  });

  it('finds the separator past a title line, and a quoted cell after a space', () => {
    expect(parseTable('Literacy, 2021\nDistrict\tRate\nKaski\t80\nJhapa\t70')[1]).toEqual(['District', 'Rate']);
    expect(parseTable('District, Value\nJhapa, "5"')[1]).toEqual(['Jhapa', '5']);
  });

  it('knows totals, old zones and the valley are not districts', () => {
    for (const t of ['Kosi', 'Nepal Total', 'Kathmandu Valley', 'Bheri']) expect(matchDistrict(t), t).toEqual({ reason: 'total' });
  });
});
