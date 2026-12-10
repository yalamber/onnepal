import { describe, test, expect } from 'vitest';
import { cityFacts } from '@/lib/city-facts';
import { NEPAL_CITIES, cityCoords } from '@/lib/nepal-cities';

describe('cityFacts', () => {
  test('Kathmandu and Pokhara: where they are and how high', () => {
    const ktm = cityFacts('kathmandu');
    expect(ktm).toMatchObject({ district: 'Kathmandu', province: 'Bagmati' });
    expect(ktm!.elevationM).toBeGreaterThan(1250);
    expect(ktm!.elevationM).toBeLessThan(1450);
    const pkr = cityFacts('pokhara');
    expect(pkr).toMatchObject({ district: 'Kaski', province: 'Gandaki' });
    expect(pkr!.elevationM).toBeGreaterThan(750);
    expect(pkr!.elevationM).toBeLessThan(950);
    expect(pkr!.municipality).toContain('Pokhara');
  });
  test('every Nepal city has a location inside Nepal, a district and a province', () => {
    for (const c of NEPAL_CITIES) {
      const at = cityCoords(c.slug);
      expect(at, c.slug).not.toBeNull();
      expect(at!.lat, c.slug).toBeGreaterThan(26.3);
      expect(at!.lat, c.slug).toBeLessThan(30.5);
      expect(at!.lon, c.slug).toBeGreaterThan(80);
      expect(at!.lon, c.slug).toBeLessThan(88.3);
      const f = cityFacts(c.slug);
      expect(f?.district, c.slug).toBeTruthy();
      expect(f?.province, c.slug).toBeTruthy();
    }
  });
  test('hand-placed towns land in the right district', () => {
    const expected: Record<string, string> = {
      lukla: 'Solukhumbu', jomsom: 'Mustang', mustang: 'Mustang', manang: 'Manang', damauli: 'Tanahu', besisahar: 'Lamjung',
      charikot: 'Dolakha', nagarkot: 'Bhaktapur', thamel: 'Kathmandu', palpa: 'Palpa', kapilvastu: 'Kapilbastu', bardiya: 'Bardiya',
      solukhumbu: 'Solukhumbu', darchula: 'Darchula', dailekh: 'Dailekh', malangwa: 'Sarlahi', lekhnath: 'Kaski', daman: 'Makawanpur',
      // Names shared with a municipality elsewhere, or with a different centre: placed by hand.
      patan: 'Lalitpur', tatopani: 'Myagdi', dang: 'Dang',
      siddharthanagar: 'Rupandehi', tansen: 'Palpa', dhankuta: 'Dhankuta', rajbiraj: 'Saptari', lahan: 'Siraha', gaur: 'Rautahat',
      kalaiya: 'Bara', mechinagar: 'Jhapa', banepa: 'Kabhrepalanchok', dhulikhel: 'Kabhrepalanchok', bandipur: 'Tanahu',
      tikapur: 'Kailali', bhadrapur: 'Jhapa', birtamod: 'Jhapa', inaruwa: 'Sunsari', bidur: 'Nuwakot', waling: 'Syangja',
    };
    for (const [slug, district] of Object.entries(expected)) expect(cityFacts(slug)?.district, slug).toBe(district);
  });
  test('cities abroad and unknown names have none', () => {
    expect(cityFacts('sydney')).toBeNull();
    expect(cityFacts('nope')).toBeNull();
    expect(cityFacts('__proto__')).toBeNull();
  });
});

describe('hill towns sit at their bazaar, not the middle of the municipality', () => {
  test('Bandipur and Dhulikhel', () => {
    expect(cityFacts('bandipur')!.elevationM).toBeGreaterThan(900);
    expect(cityFacts('dhulikhel')!.elevationM).toBeGreaterThan(1400);
  });
});
