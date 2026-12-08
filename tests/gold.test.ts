import { describe, test, expect } from 'vitest';
import { parseFenegosidaToday, parseFenegosidaHistory } from '@/lib/nepal-data';

const TODAY = [
  { id: 16295, todayDate: '2026-12-08T04:57:47.925+00:00', rateType: 'छापावाल सुन (१० ग्राम)', todayBaseRatePerGram: 218280.0, yestardayBaseRatePerGram: 218195.0 },
  { id: 16296, todayDate: '2026-12-08T04:57:47.925+00:00', rateType: 'छापावाल सुन (१ तोला)', todayBaseRatePerGram: 254600.0, yestardayBaseRatePerGram: 254500.0 },
  { id: 16297, todayDate: '2026-12-08T04:57:47.925+00:00', rateType: 'असली चाँदी दर (१० ग्राम)', todayBaseRatePerGram: 2859.5, yestardayBaseRatePerGram: 2872.0 },
  { id: 16298, todayDate: '2026-12-08T04:57:47.925+00:00', rateType: 'असली चाँदी दर (१ तोला)', todayBaseRatePerGram: 3335.0, yestardayBaseRatePerGram: 3350.0 },
];

describe('parseFenegosidaToday', () => {
  test('picks per-tola gold and silver from the today payload', () => {
    expect(parseFenegosidaToday(TODAY)).toEqual({ fineGoldTola: 254600, silverTola: 3335 });
  });

  test('rejects implausible gold and missing payloads', () => {
    expect(parseFenegosidaToday([{ ...TODAY[1], todayBaseRatePerGram: 12 }])).toBeNull();
    expect(parseFenegosidaToday({ error: 'x' })).toBeNull();
    expect(parseFenegosidaToday([])).toBeNull();
  });

  test('keeps gold when silver is missing', () => {
    expect(parseFenegosidaToday([TODAY[1]])).toEqual({ fineGoldTola: 254600, silverTola: null });
  });
});

describe('parseFenegosidaHistory', () => {
  test('groups month rows into ascending per-day tola points', () => {
    const rows = [
      { id: 2, todayDate: '2026-12-02', rateType: 'छापावाल सुन (१ तोला)', baseRatePerGram: 245000.0 },
      { id: 1, todayDate: '2026-12-01', rateType: 'छापावाल सुन (१ तोला)', baseRatePerGram: 244000.0 },
      { id: 3, todayDate: '2026-12-01', rateType: 'असली चाँदी दर (१ तोला)', baseRatePerGram: 3300.0 },
      { id: 4, todayDate: '2026-12-01', rateType: 'छापावाल सुन (१० ग्राम)', baseRatePerGram: 209190.0 },
    ];
    expect(parseFenegosidaHistory(rows)).toEqual([
      { day: '2026-12-01', tola: 244000, silver: 3300 },
      { day: '2026-12-02', tola: 245000, silver: null },
    ]);
  });

  test('returns [] for an error payload', () => {
    expect(parseFenegosidaHistory({ status: 500 })).toEqual([]);
  });
});
