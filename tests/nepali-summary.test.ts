import { describe, test, expect } from 'vitest';
import { forexSummaryNe, fuelSummaryNe, goldSummaryNe, neNumber, vegSummaryNe } from '@/lib/nepali-summary';

describe('neNumber', () => {
  test('Devanagari digits with Nepali grouping (lakh, thousand)', () => {
    expect(neNumber(255700)).toBe('२,५५,७००');
    expect(neNumber(3335)).toBe('३,३३५');
    expect(neNumber(200)).toBe('२००');
    expect(neNumber(12345678)).toBe('१,२३,४५,६७८');
  });
  test('two decimals only when there is a fraction', () => {
    expect(neNumber(148.36)).toBe('१४८.३६');
    expect(neNumber(97.7)).toBe('९७.७०');
    expect(neNumber(65)).toBe('६५');
  });
});

describe('goldSummaryNe', () => {
  test('gold and silver per tola, with the Nepali date', () => {
    expect(goldSummaryNe({ fineGoldTola: 255700, silverTola: 3335 }, 'मंसिर २४, २०८३')).toBe(
      'आजको सुनचाँदीको भाउ (मंसिर २४, २०८३): छापावाल सुन प्रति तोला रू २,५५,७०० र चाँदी प्रति तोला रू ३,३३५ छ।',
    );
  });
  test('gold alone when silver is missing; no date when it is unknown; nothing without data', () => {
    expect(goldSummaryNe({ fineGoldTola: 255700, silverTola: null }, null)).toBe('आजको सुनको भाउ: छापावाल सुन प्रति तोला रू २,५५,७०० छ।');
    expect(goldSummaryNe(null, 'मंसिर २४, २०८३')).toBeNull();
  });
});

describe('forexSummaryNe', () => {
  const rates = [
    { iso3: 'USD', name: 'U.S. Dollar', unit: 1, buy: 147.96, sell: 148.36 },
    { iso3: 'EUR', name: 'European Euro', unit: 1, buy: 160.8, sell: 161.24 },
    { iso3: 'JPY', name: 'Japanese Yen', unit: 10, buy: 9.5, sell: 9.56 },
    { iso3: 'XYZ', name: 'Unknown', unit: 1, buy: 1, sell: 2 },
  ];
  test('the dollar with both rates, then other currencies by selling rate, units spelled out', () => {
    expect(forexSummaryNe(rates)).toBe(
      'नेपाल राष्ट्र बैंकले तोकेको आजको विनिमय दर: अमेरिकी डलर एकको खरिद दर रू १४७.९६ र बिक्री दर रू १४८.३६ छ। ' +
      'अन्य मुद्राको बिक्री दर: युरो १ = रू १६१.२४, जापानी येन १० = रू ९.५६।',
    );
  });
  test('no dollar, no sentence', () => {
    expect(forexSummaryNe(rates.filter((r) => r.iso3 !== 'USD'))).toBeNull();
    expect(forexSummaryNe([])).toBeNull();
  });
});

describe('fuelSummaryNe', () => {
  test('petrol, diesel and cooking gas in Kathmandu', () => {
    expect(fuelSummaryNe({ petrol: 200, diesel: 200, lpg: 2060, kerosene: 200 })).toBe(
      'नेपाल आयल निगमका अनुसार काठमाडौंमा पेट्रोल प्रति लिटर रू २००, डिजेल प्रति लिटर रू २०० र खाना पकाउने एलपी ग्यास प्रति सिलिन्डर रू २,०६० छ।',
    );
  });
  test('only what is known; nothing when nothing is', () => {
    expect(fuelSummaryNe({ petrol: 200 })).toBe('नेपाल आयल निगमका अनुसार काठमाडौंमा पेट्रोल प्रति लिटर रू २०० छ।');
    expect(fuelSummaryNe({ atf: 150 })).toBeNull();
    expect(fuelSummaryNe(null)).toBeNull();
  });
});

describe('vegSummaryNe', () => {
  const rows = [
    { name: 'गोलभेडा ठूलो(भारतीय)', nameEn: 'Tomato, big (Indian)', unit: 'केजी', min: 60, max: 70, avg: 65 },
    { name: 'गोलभेडा सानो(लोकल)', nameEn: 'Tomato, small (local)', unit: 'केजी', min: 40, max: 50, avg: 45 },
    { name: 'आलु रातो(लाम्चो)', nameEn: 'Potato, red (long)', unit: 'के.जी.', min: 45, max: 52, avg: 49 },
    { name: 'प्याज सुकेको(भारतीय)', nameEn: 'Onion, dry (Indian)', unit: 'केजी', min: 60, max: 70, avg: 65.5 },
    { name: 'काँक्रो', nameEn: null, unit: 'केजी', min: 30, max: 40, avg: 35 },
  ];
  test('the first tomato, potato and onion on the list, by their market names', () => {
    expect(vegSummaryNe(rows)).toBe(
      'कालीमाटी बजारको आजको थोक औसत भाउ: गोलभेडा ठूलो(भारतीय) प्रति केजी रू ६५, आलु रातो(लाम्चो) प्रति केजी रू ४९ र प्याज सुकेको(भारतीय) प्रति केजी रू ६५.५० छ।',
    );
  });
  test('nothing when none of the three is listed', () => {
    expect(vegSummaryNe(rows.slice(4))).toBeNull();
    expect(vegSummaryNe([])).toBeNull();
  });
});
