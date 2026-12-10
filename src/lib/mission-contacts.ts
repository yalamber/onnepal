/**
 * Contact details of Nepal's missions abroad, each read from the mission's
 * own website on the date in CONTACTS_CHECKED and shown with that date.
 *
 * Rules for this table:
 *  - only what the mission itself publishes, on its own site (`sources`);
 *    never a directory, never from memory;
 *  - numbers as the mission writes them. A number written the local way is
 *    marked `local` and is not turned into a link;
 *  - offices and roles, not people: no staff names, no personal mobiles
 *    (they change with every posting);
 *  - a detail the site does not state, or states two ways, is left out.
 *
 * `npx --yes tsx scripts/check-mission-contacts.ts` reads every source page
 * again and lists whatever is no longer on it. Run it, fix the table, then
 * move CONTACTS_CHECKED.
 */

export const CONTACTS_CHECKED = '2026-12-10';

export interface ContactLine {
  /** The number as the mission writes it. */
  value: string;
  label?: string;
  ext?: string;
  /** Written without a country code: only dialled like this inside the country. */
  local?: boolean;
  note?: string;
}

export interface MissionContact {
  address?: string;
  phones?: ContactLine[];
  /** Hotlines, emergency numbers and labour-section lines the mission names as such. */
  urgent?: ContactLine[];
  emails?: Array<{ address: string; label?: string }>;
  hours?: string;
  /** Pages on the mission's own site the details were read from; the first is linked. */
  sources: string[];
}

export const MISSION_CONTACTS: Record<string, MissionContact> = {
  // Gulf & Middle East
  'doha': {
    address: 'Zone Number-56, Rawdat Umm Al-Theyab Street, Street Number-681, Abu Hamour Area (Ain Khaled), Doha. Post Box No. 23002',
    phones: [{ value: '+974 44675681' }, { value: '+974 44675683' }, { value: '+974 44171962' }],
    emails: [{ address: 'eondoha@mofa.gov.np' }, { address: 'labour.doha@mofa.gov.np', label: 'labour matters' }],
    hours: 'Sunday to Thursday, 9:00 am to 5:00 pm. Consular and labour services 9 am to 2 pm.',
    sources: ['https://qa.nepalembassy.gov.np/pages/contact-detail-15/', 'https://qa.nepalembassy.gov.np/pages/regarding-office-time-12/'],
  },
  'abu-dhabi': {
    address: 'Villa No. 5, Plot No. 1, Sector 19_2, Al Aradah Street, Al Nahyan Area, Abu Dhabi. P.O. Box 38282',
    phones: [{ value: '+971 2 634 4767' }, { value: '+971 2 634 4385' }, { value: '+971 2 634 4469' }],
    emails: [
      { address: 'eonabudhabi@mofa.gov.np' },
      { address: 'support.abudhabi@mofa.gov.np', label: 'complaints, grievances and migrant workers’ issues' },
    ],
    hours: 'Monday to Friday, 9:00 to 17:00. Consular and passport services 9:00 to 14:00.',
    sources: ['https://ae.nepalembassy.gov.np/pages/contact-detail/', 'https://ae.nepalembassy.gov.np/'],
  },
  'cg-dubai': {
    phones: [
      { value: '+971 42699171', label: 'office hours' },
      { value: '+971 503949304', label: 'passports and general questions', note: 'WhatsApp messages only' },
    ],
    urgent: [{ value: '+971 503612305', label: 'Labour issues', note: 'WhatsApp messages only' }],
    emails: [{ address: 'cgndubai@mofa.gov.np' }],
    sources: ['https://dxb.nepalconsulate.gov.np/pages/contact-1/'],
  },
  'riyadh': {
    address: 'Al Urubah Street, Al Jouf Road, Sulaimania, Riyadh. P.O. Box 94384, Riyadh 11693',
    phones: [{ value: '00966 114611108' }],
    urgent: [
      { value: '0559389600', label: 'Hotline', local: true },
      { value: '011 288 3795', label: 'Labour section', local: true },
    ],
    emails: [{ address: 'eonriyadh@mofa.gov.np' }],
    hours: 'Sunday to Thursday, 08:00 to 16:00.',
    sources: ['https://sa.nepalembassy.gov.np/pages/contact-list/'],
  },
  'cg-jeddah': {
    address: 'Villa No. 33, Qutn Bin Harithah St., Al Muhammadiyah District (1), Jeddah',
    phones: [{ value: '+966-12-6226665' }, { value: '+966-12-6226683' }],
    emails: [{ address: 'cgnjeddah@mofa.gov.np' }, { address: 'laboraffairs@cgnjeddah.com', label: 'workers’ problems, rescue and exit visas' }],
    hours: 'Sunday to Thursday, 09:00 to 17:00.',
    sources: ['https://jed.nepalconsulate.gov.np/pages/contact-1/', 'https://jed.nepalconsulate.gov.np/pages/to-whom-to-contact-4/'],
  },
  'kuwait': {
    address: 'Al-Jabriya Area, Block No. 8, Street No. 13, Building No. 514, Kuwait',
    phones: [{ value: '(00965) 25321603' }, { value: '(00965) 25321604' }, { value: '(00965) 25321605' }],
    urgent: [
      { value: '+965-61008956', label: 'Hotline' },
      { value: '(00965) 25321603', ext: '26', label: 'Labour wing' },
    ],
    emails: [{ address: 'eonkuwait@mofa.gov.np' }],
    hours: 'Sunday to Thursday, 09:00 to 17:00. Consular hours 09:00 to 13:00.',
    sources: ['https://kw.nepalembassy.gov.np/pages/CONTACT-9/', 'https://kw.nepalembassy.gov.np/our-team/'],
  },
  'muscat': {
    address: 'Villa No. 2294, Way No. 2830, Shatti Al-Qurum, Muscat. P.O. Box 517, PC 116',
    phones: [
      { value: '+968 24696177', label: 'office hours only' },
      { value: '80024000', label: 'free from a phone in Oman, office hours only', local: true },
    ],
    urgent: [
      { value: '+968 71592490', label: 'Hotline, also on WhatsApp', note: 'office hours; at any time in a serious matter or emergency' },
      { value: '71592506', label: 'Labour attaché, for rescue and other emergencies', local: true },
    ],
    emails: [{ address: 'eonmuscat@mofa.gov.np' }, { address: 'eonmuscatlabour@mofa.gov.np', label: 'labour matters' }],
    hours: 'Sunday to Thursday, 8:00 am to 3:00 pm. Consular hours 8:00 am to 1:00 pm.',
    sources: [
      'https://om.nepalembassy.gov.np/pages/call-18/',
      'https://om.nepalembassy.gov.np/content/71/notice-regarding-toll-free-number-operation/',
    ],
  },
  'manama': {
    address: 'Villa 2397, Road 2437, Area 324, Juffair, Manama. P.O. Box 75933',
    phones: [{ value: '+973 17725583' }],
    urgent: [{ value: '+973 17725583', ext: '207', label: 'Labour attaché' }],
    emails: [{ address: 'eonmanama@mofa.gov.np' }],
    hours: 'Sunday to Thursday, 09:00 to 17:00.',
    sources: ['https://bh.nepalembassy.gov.np/content/14/contact/', 'https://bh.nepalembassy.gov.np/our-team/', 'https://bh.nepalembassy.gov.np/pages/office-time-15/'],
  },
  'tel-aviv': {
    address: 'Textile Center Building, 14th Floor, 2 Kaufman St., Tel Aviv 6801294',
    phones: [{ value: '03-5100111', local: true }],
    emails: [{ address: 'Telaviv@NepalEmbassyil.com' }],
    hours: 'Sunday to Thursday, from 09:00.',
    sources: ['https://il.nepalembassy.gov.np/pages/call/'],
  },

  // Asia-Pacific
  'kuala-lumpur': {
    address: 'Wisma Paradise (Level 1, 3 and 9), No. 63 Jalan Ampang, 50450 Kuala Lumpur',
    phones: [
      { value: '+60358873945', label: 'reception; deaths and compensation' },
      { value: '+60323881935', label: 'passports' },
    ],
    urgent: [
      { value: '+60358877846', label: 'Jail, detention and labour issues' },
      { value: '016-2472777', label: 'Hotline mobile', local: true, note: 'the embassy asks callers to use the landlines during office hours' },
    ],
    emails: [
      { address: 'eonkualalumpur@mofa.gov.np' },
      { address: 'labour.eonkl@mofa.gov.np', label: 'labour problems' },
      { address: 'nepallegal.kl@gmail.com', label: 'jail, legal help and rescue' },
    ],
    hours: 'Monday to Friday, 9:00 am to 5:00 pm (lunch 1:00 to 2:00 pm). Consular hours 9:00 am to 3:00 pm.',
    sources: ['https://my.nepalembassy.gov.np/pages/office-time-and-contact-details-21/'],
  },
  'bangkok': {
    address: '4/1, Soi 27, Sukhumvit 71 Road, Klong Ton, Watthana, Bangkok 10110',
    phones: [{ value: '+662 3902280' }, { value: '02 3917240', local: true }],
    urgent: [{ value: '+662 3902280', ext: '104', label: 'Rescue, repatriation, deaths and prisoners' }],
    emails: [{ address: 'eonbangkok@mofa.gov.np' }, { address: 'nepalpassportbkk@gmail.com', label: 'passports' }],
    hours: 'Monday to Friday, 09:00 to 12:00 and 13:00 to 17:00.',
    sources: ['https://th.nepalembassy.gov.np/pages/contact-4/'],
  },
  'tokyo': {
    address: 'Fukukawa House B, 6-20-28 Shimomeguro, Meguro-ku, Tokyo 153-0064',
    phones: [{ value: '03-3713-6241', local: true }, { value: '03-3713-6242', local: true }],
    emails: [{ address: 'eontokyo@mofa.gov.np' }],
    hours: 'Monday to Friday, 09:30 to 17:30.',
    sources: ['https://jp.nepalembassy.gov.np/pages/contact--11/', 'https://jp.nepalembassy.gov.np/pages/office-hours-and-holidays-16/'],
  },
  'seoul': {
    address: '19, Seonjam-ro 2-gil, Seongbuk-gu, Seoul',
    urgent: [{ value: '010-7592-1448', label: 'Rescue, trafficking and other emergencies', local: true }],
    emails: [
      { address: 'eonseoul@mofa.gov.np' },
      { address: 'labourkorea@mofa.gov.np', label: 'labour matters' },
      { address: 'legal.eonseoul@mofa.gov.np', label: 'legal issues of students and workers' },
    ],
    hours: 'Monday to Friday, from 9:30 am. Consular service 9:30 am to 2:00 pm.',
    sources: ['https://kr.nepalembassy.gov.np/pages/contact-detail-17/'],
  },
  'new-delhi': {
    address: 'Barakhamba Road, New Delhi 110001',
    phones: [{ value: '+91-11 23476200' }, { value: '+91-11 23476250' }],
    urgent: [{ value: '+918929601925', label: 'Emergency consular services outside office hours' }],
    emails: [{ address: 'eonnewdelhi@mofa.gov.np' }, { address: 'consular.delhi@mofa.gov.np', label: 'consular section' }],
    hours: 'Monday to Friday, 9:00 am to 5:00 pm.',
    sources: ['https://in.nepalembassy.gov.np/pages/contact-embassy-4/'],
  },
  'dhaka': {
    address: 'United Nations Road-02, Baridhara Diplomatic Enclave, Dhaka 1212',
    phones: [{ value: '(+880 2) 222292490' }, { value: '(+880 2) 222292568' }],
    emails: [{ address: 'eondhaka@dhaka.net' }, { address: 'consular@eondhaka.net', label: 'consular section' }],
    hours: 'Sunday to Thursday, 09:00 to 17:00.',
    sources: ['https://bd.nepalembassy.gov.np/pages/contact-us-13/'],
  },
  'islamabad': {
    address: 'House No. 6, Gomal Road, Sector E/7, Islamabad',
    phones: [{ value: '(+92) 512610317' }],
    emails: [{ address: 'eonislamabad@mofa.gov.np' }],
    hours: 'Monday to Friday, 09:00 to 17:00.',
    sources: ['https://pk.nepalembassy.gov.np/pages/contact-7/'],
  },
  'colombo': {
    address: '19-A/2, Alfred Place, Colombo 3',
    phones: [{ value: '(+94) 11-268-9656' }],
    emails: [{ address: 'eoncolombo@mofa.gov.np' }],
    hours: 'Monday to Friday, 09:30 to 17:00.',
    sources: ['https://lk.nepalembassy.gov.np/pages/contact/'],
  },
  'beijing': {
    address: 'No. 1, Xi Liu Jie, San Li Tun, Beijing 100600',
    phones: [{ value: '0086-10-6532-1795' }],
    emails: [{ address: 'beijing@nepalembassy.org.cn' }],
    hours: 'Monday to Friday, 09:00 to 17:00.',
    sources: ['https://cn.nepalembassy.gov.np/contact-us/', 'https://cn.nepalembassy.gov.np/our-team/'],
  },
  'cg-hong-kong': {
    address: 'Unit 715, 7th Floor, North Tower, Concordia Plaza, No. 1 Science Museum Road, Tsim Sha Tsui (East), Kowloon',
    phones: [{ value: '(852) 2369 7813' }],
    emails: [{ address: 'cgnhongkong@mofa.gov.np' }],
    hours: 'Monday to Friday, 09:00 to 17:00 (lunch 13:00 to 14:00). Passport and consular services by appointment.',
    sources: ['https://hkg.nepalconsulate.gov.np/pages/contact-us/', 'https://hkg.nepalconsulate.gov.np/pages/office-hours-public-holidays/'],
  },
  'canberra': {
    address: '22 Kareelah Vista, O’Malley, Canberra ACT 2606',
    emails: [
      { address: 'consular.canberra@mofa.gov.np', label: 'consular matters' },
      { address: 'gunaso.eoncanberra@mofa.gov.np', label: 'passports' },
    ],
    hours: 'Monday to Friday, 9:00 am to 1:00 pm and 2:00 pm to 5:00 pm. Consular hours 9:00 am to 1:00 pm.',
    sources: ['https://au.nepalembassy.gov.np/pages/16/'],
  },

  // Europe
  'london': {
    address: '12A Kensington Palace Gardens, London W8 4QU',
    phones: [{ value: '+44 (0)207 229 1594' }],
    urgent: [{ value: '+44 (0)7404 939274', label: 'Emergencies, outside office hours only' }],
    emails: [{ address: 'info@nepembassy.org.uk' }, { address: 'consular@nepembassy.org.uk', label: 'consular section' }],
    hours: 'Monday to Friday, 9:00 to 13:00 and 14:00 to 17:00.',
    sources: ['https://uk.nepalembassy.gov.np/pages/contact-us/', 'https://uk.nepalembassy.gov.np/pages/office-time/'],
  },
  'berlin': {
    address: 'Guerickestrasse 27, 10587 Berlin',
    phones: [{ value: '+49 (030)34359920' }],
    emails: [{ address: 'berlin@nepalembassy.de' }, { address: 'consular.berlin@mofa.gov.np', label: 'consular section' }],
    sources: ['https://de.nepalembassy.gov.np/contact-us/', 'https://de.nepalembassy.gov.np/our-team/'],
  },
  'paris': {
    address: '45 bis, Rue des Acacias, 75017 Paris',
    phones: [{ value: '+33(0) 1 77 13 82 71' }, { value: '+33(0) 1 46 22 48 67' }],
    urgent: [{ value: '+33(0) 6 10 50 54 88', label: 'Hotline' }],
    emails: [{ address: 'eonparis@mofa.gov.np', label: 'official and consular matters' }, { address: 'nepalinparis@noos.fr', label: 'general questions' }],
    hours: 'Monday to Friday, 09:30 to 17:30. Documents 10:00 to 13:00.',
    sources: ['https://fr.nepalembassy.gov.np/pages/contact-us-11/', 'https://fr.nepalembassy.gov.np/pages/office-time-10/'],
  },
  'brussels': {
    address: '210 Avenue Brugmann, 1050 Brussels',
    phones: [{ value: '0032 2 346 26 58' }],
    emails: [{ address: 'eonbrussels@mofa.gov.np' }],
    hours: 'Monday to Friday, 9:00 am to 5:00 pm.',
    sources: ['https://be.nepalembassy.gov.np/pages/contact/'],
  },
  'vienna': {
    address: 'Schwindgasse 5/1/6, 1040 Vienna',
    phones: [{ value: '(+43) 12350275-01' }],
    urgent: [{ value: '(+43) 12350275-21', label: 'Rescue, repatriation, deaths and prisoners' }],
    emails: [{ address: 'consular@nepalmission.at', label: 'consular section' }, { address: 'mission@nepalmission.at' }],
    hours: 'Monday to Friday, 09:00 to 17:00. Visa and consular services 10:00 to 15:00.',
    sources: ['https://at.nepalembassy.gov.np/pages/contact-5/'],
  },
  'lisbon': {
    address: 'Rua Pero de Alenquer 29, 1400-069 Lisbon',
    phones: [{ value: '+351-213011308' }],
    emails: [{ address: 'eonlisbon@mofa.gov.np' }],
    hours: 'Office hours 09:00 am to 05:00 pm. Document attestation 09:00 am to 01:00 pm.',
    sources: ['https://pt.nepalembassy.gov.np/pages/contact-1/', 'https://pt.nepalembassy.gov.np/'],
  },
  'moscow': {
    address: '2nd Neopalimovsky Pereulok 14/7, Moscow 119121',
    phones: [{ value: '+74992528215' }],
    emails: [{ address: 'eonmoscow@mofa.gov.np' }],
    hours: 'Monday to Friday, 09:00 to 17:00. Passport and consular service 10:30 to 13:00 and 14:00 to 16:00.',
    sources: ['https://ru.nepalembassy.gov.np/pages/contact-us-10/', 'https://ru.nepalembassy.gov.np/pages/office-time-1/'],
  },

  // Americas
  'washington': {
    address: '2730 34th Place NW, Washington, DC 20007',
    phones: [
      { value: '(202) 774-4780', label: 'general questions', local: true },
      { value: '(202) 480-6858', label: 'consular and passport matters', local: true },
    ],
    emails: [{ address: 'info@nepalembassyusa.org' }, { address: 'consular@nepalembassyusa.org', label: 'consular section' }],
    sources: ['https://us.nepalembassy.gov.np/pages/contact-3/'],
  },
  'cg-new-york': {
    address: '228 East 45th Street, 4th Floor, New York, NY 10017',
    phones: [{ value: '917-675-6783', local: true }],
    emails: [{ address: 'cgnnewyork@mofa.gov.np' }],
    hours: 'Monday to Friday, 9 am to 5 pm. Consular hours 9:30 am to 2:30 pm.',
    sources: ['https://nyc.nepalconsulate.gov.np/pages/introduction/', 'https://nyc.nepalconsulate.gov.np/pages/office-time-8/'],
  },
  'cg-dallas': {
    address: '1230 River Bend Drive, Suite 220, Dallas, TX 75247',
    phones: [{ value: '+1 972 803 5394' }],
    emails: [{ address: 'info@nepalconsulatedallas.org' }],
    hours: 'Monday to Friday, 09:00 to 17:00. Consular services 10:00 to 12:30.',
    sources: ['https://dls.nepalconsulate.gov.np/pages/contact/'],
  },
  'ottawa': {
    address: '408 Queen St, Ottawa, ON K1R 5A7',
    phones: [{ value: '+1 613 680 5513' }],
    emails: [{ address: 'nepalembassy@rogers.com' }, { address: 'nepal.epp@gmail.com', label: 'passports and consular matters' }],
    hours: 'Monday to Friday, 09:00 to 17:00 (to 16:00 from 15 November to 14 March). Consular hours 10:00 to 15:00.',
    sources: ['https://ca.nepalembassy.gov.np/pages/contact-10/', 'https://ca.nepalembassy.gov.np/pages/3/'],
  },
  'brasilia': {
    address: 'SHIS QI 11, Conjunto 3, Casa 20, Lago Sul, Brasília 71625-230',
    phones: [{ value: '+55 61 3222.5542' }],
    emails: [{ address: 'eonbrasilia@mofa.gov.np' }],
    hours: 'Monday to Friday, 9:00 to 13:00 and 14:00 to 17:00.',
    sources: ['https://br.nepalembassy.gov.np/pages/contact-us-8/'],
  },

  // Africa
  'cairo': {
    address: '23 Mohammed Mazhar, Zamalek, Cairo',
    phones: [{ value: '+20227369482' }],
    emails: [{ address: 'eoncairo@mofa.gov.np' }],
    hours: 'Sunday to Thursday, 9:00 am to 4:00 pm.',
    sources: ['https://eg.nepalembassy.gov.np/contact-us/'],
  },
};

export function contactFor(missionId: string): MissionContact | null {
  return MISSION_CONTACTS[missionId] ?? null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-12-10" → "10 December 2026" */
export function checkedOn(iso: string = CONTACTS_CHECKED): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/**
 * A tel: link for a number written with its country code (+, 00). A number
 * written the local way gets none: it would dial the wrong place from abroad.
 */
export function telHref(value: string): string | null {
  let v = value.trim();
  const intl = /^\(?\s*(\+|00)/.test(v);
  if (!intl) return null;
  // "+44 (0)207…", "+49 (030)…": the bracketed trunk zero is dropped after a country code.
  if (!v.startsWith('(')) v = v.replace(/\(0(\d*)\)/g, '$1');
  let digits = v.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  return digits.length >= 8 ? `tel:+${digits}` : null;
}

export function lineText(line: ContactLine, country: string): string {
  let s = line.value;
  if (line.ext) s += `, extension ${line.ext}`;
  if (line.local) s += ` (dialled inside ${country})`;
  return s;
}

const DEVA_ZERO = 0x0966;

/** Every digit in a text, Devanagari ones included, as one string. */
export function digitsOf(text: string): string {
  let out = '';
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c >= 48 && c <= 57) out += ch;
    else if (c >= DEVA_ZERO && c <= DEVA_ZERO + 9) out += String(c - DEVA_ZERO);
  }
  return out;
}

/**
 * Which of a contact's numbers and addresses are no longer on its source
 * pages. `partial`: only the last seven digits were found (pages often
 * write "6226665, 6226683"); worth a look, not a failure.
 */
export function checkContact(
  contact: Pick<MissionContact, 'phones' | 'urgent' | 'emails'>,
  pagesText: string,
): { missing: string[]; partial: string[] } {
  const pageDigits = digitsOf(pagesText);
  const lower = pagesText.toLowerCase();
  const missing: string[] = [];
  const partial: string[] = [];
  for (const l of [...(contact.phones ?? []), ...(contact.urgent ?? [])]) {
    const d = digitsOf(l.value);
    if (pageDigits.includes(d)) continue;
    if (d.length >= 7 && pageDigits.includes(d.slice(-7))) { if (!partial.includes(l.value)) partial.push(l.value); }
    else if (!missing.includes(l.value)) missing.push(l.value);
  }
  for (const e of contact.emails ?? []) {
    if (!lower.includes(e.address.toLowerCase())) missing.push(e.address);
  }
  return { missing, partial };
}

/** Countries most Nepalis go to on a labour approval: their city pages carry the worker-help block. */
const WORKER_COUNTRIES = new Set(['Qatar', 'UAE', 'Saudi Arabia', 'Kuwait', 'Oman', 'Bahrain', 'Malaysia', 'South Korea', 'Japan']);

export function showsWorkerHelp(country: string): boolean {
  return WORKER_COUNTRIES.has(country);
}
