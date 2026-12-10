import { describe, test, expect } from 'vitest';
import { NEPAL_MISSIONS } from '@/lib/embassies';
import {
  MISSION_CONTACTS, CONTACTS_CHECKED, checkedOn, contactFor, telHref, lineText,
  digitsOf, checkContact, showsWorkerHelp,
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
});

describe('lineText', () => {
  test('extension and where it can be dialled from', () => {
    expect(lineText({ value: '+973 17725583', ext: '207' }, 'Bahrain')).toBe('+973 17725583, extension 207');
    expect(lineText({ value: '0559389600', local: true }, 'Saudi Arabia')).toBe('0559389600 (dialled inside Saudi Arabia)');
    expect(lineText({ value: '+974 44675681' }, 'Qatar')).toBe('+974 44675681');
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
  test('a number is found in full, or by its last seven digits when the page abbreviates', () => {
    const page = 'Tel: +966-12-6226665, 6226683 हटलाइन ०५५९३८९६०० cgn@mofa.gov.np';
    expect(checkContact(contact, page)).toEqual({ missing: [], partial: ['+966-12-6226683'] });
  });
  test('what the page no longer shows is reported', () => {
    expect(checkContact(contact, 'Tel: +966-12-6226665').missing).toEqual(['+966-12-6226683', '0559389600', 'CGN@mofa.gov.np']);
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
      for (const l of [...(c.phones ?? []), ...(c.urgent ?? [])]) {
        expect(l.value.trim(), id).not.toBe('');
        if (!telHref(l.value) && !/^\(\d{3}\) /.test(l.value)) expect(l.local, `${id} ${l.value}`).toBe(true);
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
});
