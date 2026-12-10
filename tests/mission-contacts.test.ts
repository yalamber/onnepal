import { describe, test, expect } from 'vitest';
import { NEPAL_MISSIONS } from '@/lib/embassies';
import {
  MISSION_CONTACTS, CONTACTS_CHECKED, CALLING_CODE, checkedOn, contactFor, telHref, lineHref, lineLabel, lineSuffix,
  digitsOf, pageText, checkContact, showsWorkerHelp,
} from '@/lib/mission-contacts';
import { WORKER_HELP } from '@/lib/worker-help';

describe('telHref', () => {
  test('numbers written with a country code become links', () => {
    expect(telHref('+974 44675681')).toBe('tel:+97444675681');
    expect(telHref('00966 114611108')).toBe('tel:+966114611108');
    expect(telHref('(00965) 25321603')).toBe('tel:+96525321603');
    expect(telHref('(+880 2) 222292490')).toBe('tel:+8802222292490');
    expect(telHref('0086-10-6532-1795')).toBe('tel:+861065321795');
  });
  test('the trunk zero in brackets is not dialled from abroad', () => {
    expect(telHref('+44 (0)207 229 1594')).toBe('tel:+442072291594');
    expect(telHref('+49 (030)34359920')).toBe('tel:+493034359920');
    expect(telHref('+33(0) 1 77 13 82 71')).toBe('tel:+33177138271');
  });
  test('numbers written the local way are left as text', () => {
    expect(telHref('0559389600')).toBeNull();
    expect(telHref('03-3713-6241')).toBeNull();
    expect(telHref('(202) 774-4780')).toBeNull();
    expect(telHref('1141')).toBeNull();
  });
  test('a leading bracketed country code keeps its digits; a later bracketed zero goes', () => {
    expect(telHref('(+43) 12350275-01')).toBe('tel:+431235027501');
    expect(telHref('(+44) (0)20 7229 1594')).toBe('tel:+442072291594');
  });
  test('anything it cannot read safely is not a link', () => {
    expect(telHref('+९७४ 44675681')).toBeNull(); // would have dialled +44…
    expect(telHref('+971 2 634 4767 / 4385')).toBeNull(); // two numbers in one value
    expect(telHref('+966-12-6226665, 6226683')).toBeNull();
  });
});

describe('lineHref and lineLabel', () => {
  test('a number the mission takes only WhatsApp messages on opens a chat, never a call', () => {
    const line = { value: '+971 503612305', label: 'Labour issues', channel: 'whatsapp' as const };
    expect(lineHref(line)).toBe('https://wa.me/971503612305');
    expect(lineLabel(line)).toBe('Labour issues, WhatsApp messages only');
  });
  test('a number that is only on Viber or Imo is not a link', () => {
    expect(lineHref({ value: '+977-9851347222', channel: 'viber-imo' })).toBeNull();
  });
  test('a number written with a country code but no plus uses its full form', () => {
    expect(lineHref({ value: '(852) 2369 7813', dial: '+852 2369 7813' })).toBe('tel:+85223697813');
    expect(lineHref({ value: '+974 44675681', label: 'reception' })).toBe('tel:+97444675681');
    expect(lineLabel({ value: '+974 44675681', label: 'reception' })).toBe('Reception');
    expect(lineLabel({ value: '+974 44675681' })).toBeNull();
  });
});

describe('lineSuffix', () => {
  test('an extension follows the number', () => {
    expect(lineSuffix({ value: '+973 17725583', ext: '207' }, 'Bahrain')).toBe(', extension 207');
    expect(lineSuffix({ value: '+974 44675681' }, 'Qatar')).toBe('');
  });
  test('a local number says where it works and how to dial it from elsewhere', () => {
    expect(lineSuffix({ value: '0559389600', local: true }, 'Saudi Arabia'))
      .toBe(' (inside Saudi Arabia; from another country dial +966 and leave off the first 0)');
    expect(lineSuffix({ value: '71592506', local: true }, 'Oman')).toBe(' (inside Oman; from another country dial +968 first)');
    expect(lineSuffix({ value: '(202) 774-4780', local: true }, 'USA')).toBe(' (inside the USA; from another country dial +1 first)');
  });
  test('a toll-free number works only inside the country; notes share one bracket', () => {
    expect(lineSuffix({ value: '80024000', insideOnly: true, note: 'office hours only' }, 'Oman')).toBe(' (inside Oman only; office hours only)');
  });
});

describe('checkContact', () => {
  const contact = {
    phones: [{ value: '+966-12-6226665' }, { value: '+966-12-6226683' }],
    urgent: [{ label: 'Hotline', value: '0559389600', local: true }],
    emails: [{ address: 'CGN@mofa.gov.np' }],
    sources: ['https://jed.nepalconsulate.gov.np/pages/contact-1/'],
  };
  test('digits are compared whatever the script or spacing', () => {
    expect(digitsOf('फोन ०११ २८८ ३७९५, +966 12-622')).toBe('011288379596612622');
  });
  test('a number is found in full, or as an abbreviation after another number', () => {
    const page = '<p>Tel: +966-12-6226665, 6226683</p> हटलाइन ०५५९३८९६०० <a href="mailto:cgn@mofa.gov.np">Email</a>';
    expect(checkContact(contact, page)).toEqual({ missing: [], partial: ['+966-12-6226683'] });
  });
  test('what the page no longer shows is reported', () => {
    expect(checkContact(contact, 'Tel: +966-12-6226665').missing).toEqual(['+966-12-6226683', '0559389600', 'CGN@mofa.gov.np']);
  });
  test('the same ending under another country or area code is not a match', () => {
    const c = { phones: [{ value: '+966 503612305' }] };
    expect(checkContact(c, 'WhatsApp: +971 503612305').missing).toEqual(['+966 503612305']);
    expect(checkContact({ phones: [{ value: '+971 503612305' }] }, 'WhatsApp: +971 553612305').missing).toEqual(['+971 503612305']);
  });
  test('digits in scripts, in links and across table cells are not a number on the page', () => {
    expect(pageText('<script>var v=1715925060;</script><style>.a{width:80024000px}</style><b>Hi</b>').trim()).toBe('Hi');
    expect(checkContact({ phones: [{ value: '71592506' }] }, '<script src="app.js?v=1715925060"></script>').missing).toEqual(['71592506']);
    expect(checkContact({ phones: [{ value: '80024000' }] }, '<td>P.O. Box 800</td><td>24000 Muscat</td>').missing).toEqual(['80024000']);
  });
  test('an extension has to be on the page too; a short number cannot be checked', () => {
    const c = { phones: [{ value: '+973 17725583', ext: '207' }] };
    expect(checkContact(c, 'O: +97317725583 Ext.207').missing).toEqual([]);
    expect(checkContact(c, 'O: +97317725583 Ext.215').missing).toEqual(['+973 17725583 extension 207']);
    expect(checkContact({ phones: [{ value: '1141' }] }, 'call 1141').missing).toEqual(['1141 (too short to check)']);
  });
  test('an email inside a longer address is not a match', () => {
    const c = { emails: [{ address: 'info@nepembassy.org.uk' }] };
    expect(checkContact(c, 'write to visainfo@nepembassy.org.uk').missing).toEqual(['info@nepembassy.org.uk']);
    expect(checkContact(c, 'write to info@nepembassy.org.uk.').missing).toEqual([]);
  });
});

describe('the contact table', () => {
  const byId = new Map(NEPAL_MISSIONS.map((m) => [m.id, m]));
  test('every entry belongs to a listed mission and names an official page it was read from', () => {
    for (const [id, c] of Object.entries(MISSION_CONTACTS)) {
      const m = byId.get(id);
      expect(m, id).toBeTruthy();
      expect(c.sources.length, id).toBeGreaterThan(0);
      for (const s of c.sources) {
        expect(new URL(s).host, `${id} ${s}`).toMatch(/(^|\.)(nepalembassy|nepalconsulate)\.gov\.np$/);
        // the mission's own site, not another mission's
        expect(new URL(s).host, `${id} ${s}`).toBe(new URL(m!.website!).host);
      }
    }
  });
  test('no entry is empty, and local numbers are marked so nobody dials them from abroad', () => {
    for (const [id, c] of Object.entries(MISSION_CONTACTS)) {
      expect((c.phones?.length ?? 0) + (c.emails?.length ?? 0), id).toBeGreaterThan(0);
      const cc = CALLING_CODE[byId.get(id)!.country];
      expect(cc, id).toBeTruthy();
      for (const l of [...(c.phones ?? []), ...(c.urgent ?? [])]) {
        // one number per value, in plain digits and the usual punctuation
        expect(l.value, id).toMatch(/^[0-9 ()+.\-]+$/);
        const tel = l.dial ? telHref(l.dial) : telHref(l.value);
        if (tel) {
          // the mission's own country, and no trunk zero after the code
          expect(tel, `${id} ${l.value}`).toMatch(new RegExp(`^tel:\\+${cc}[1-9]`));
          expect(l.local || l.insideOnly, `${id} ${l.value}`).toBeFalsy();
          if (l.dial) expect(digitsOf(l.dial), `${id} ${l.value}`).toBe(digitsOf(l.value));
        } else {
          // no link: the reader is told why
          expect(l.local || l.insideOnly, `${id} ${l.value}`).toBe(true);
        }
        if (l.channel) expect(lineHref(l) ?? '', `${id} ${l.value}`).not.toMatch(/^tel:/);
      }
      for (const e of c.emails ?? []) expect(e.address, id).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/i);
    }
  });
  test('the missions most workers depend on all have details', () => {
    for (const id of ['doha', 'abu-dhabi', 'cg-dubai', 'riyadh', 'cg-jeddah', 'kuwait', 'muscat', 'manama', 'kuala-lumpur']) {
      expect(contactFor(id), id).toBeTruthy();
    }
    expect(contactFor('yangon')).toBeNull();
  });
  test('the date the details were read', () => {
    expect(CONTACTS_CHECKED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(checkedOn('2026-12-10')).toBe('10 December 2026');
  });
});

describe('worker help', () => {
  test('shown for the Gulf, Malaysia, South Korea and Japan', () => {
    for (const c of ['Qatar', 'UAE', 'Saudi Arabia', 'Kuwait', 'Oman', 'Bahrain', 'Malaysia', 'South Korea', 'Japan']) expect(showsWorkerHelp(c), c).toBe(true);
    for (const c of ['UK', 'USA', 'Australia', 'India']) expect(showsWorkerHelp(c), c).toBe(false);
  });
  test('every entry links to a Government of Nepal site', () => {
    expect(WORKER_HELP.length).toBeGreaterThan(2);
    for (const h of WORKER_HELP) {
      for (const l of h.links) expect(new URL(l.href).host, h.id).toMatch(/\.gov\.np$/);
    }
  });
  test('its numbers are Nepal numbers: a call link only with +977, otherwise the label says where they work', () => {
    for (const h of WORKER_HELP) {
      for (const l of h.lines) {
        const href = lineHref(l);
        if (href) expect(href, `${h.id} ${l.value}`).toMatch(/^tel:\+977[1-9]/);
        else expect(`${l.label} ${l.channel ?? ''}`, `${h.id} ${l.value}`).toMatch(/from Nepal|viber-imo/i);
      }
    }
  });
  test('shown only for countries the site has city pages for', async () => {
    const { DIASPORA_CITIES } = await import('@/lib/nepal-cities');
    const countries = new Set(DIASPORA_CITIES.map((c) => c.country));
    for (const c of ['Qatar', 'UAE', 'Saudi Arabia', 'Kuwait', 'Oman', 'Bahrain', 'Malaysia', 'South Korea', 'Japan']) expect(countries.has(c), c).toBe(true);
  });
});
