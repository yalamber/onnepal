/**
 * Nepali names in Latin letters, the plain way names are usually written in Nepal (no diacritics: "Kshitij
 * Thebe", "Gajendra Prasad Tumyang Limbu"). Used where the Election Commission gives a name only in Devanagari;
 * every page that shows one says the spelling is OnNepal's. Pure and tested.
 *
 * Rules: a consonant carries an "a" unless a vowel sign or virama follows; the "a" is dropped at the end of a
 * word (राम → Ram), except after a conjunct (मिश्र → Mishra) or ya (सूर्य stays Surya). Long and short vowels
 * are written alike (ी and ि are both i).
 */

const CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n', प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'w', श: 'sh', ष: 'sh',
  स: 's', ह: 'h', ळ: 'l', 'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
};
const VOWELS: Record<string, string> = { अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', अं: 'am' };
const SIGNS: Record<string, string> = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॅ': 'e', 'ॉ': 'o' };
const VIRAMA = '्';
const NASAL = new Set(['ं', 'ँ']);
const DIGITS = '०१२३४५६७८९';

interface Unit { latin: string; vowel: 'a' | 'none' | 'sign' | 'free'; cons: string; afterVirama: boolean; tail: string }

function word(w: string): string {
  const chars = [...w.normalize('NFC').replace(/\u200c|\u200d/g, '')
    // Vowel signs typed in two pieces (ा + ै for ौ), and ङ्ग, which is written "ng" (तामाङ्ग Tamang).
    .replace(/ाै/g, 'ौ').replace(/ाे/g, 'ो').replace(/ङ्ग/g, 'ङ')];
  // Units: a consonant with its vowel (inherent "a", a sign, or none after a virama), or a free vowel or other mark.
  const units: Unit[] = [];
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    if (chars[i + 1] === '\u093c') { c = c + '\u093c'; i++; }
    const last = units[units.length - 1];
    if (CONSONANTS[c] !== undefined) {
      const afterVirama = !!last && last.vowel === 'none' && last.cons !== '';
      // व is "b" in names (Deuba, Rabi), "w" when it closes a cluster (Bishwa, Swar).
      let latin = c === 'व' ? (afterVirama ? 'w' : 'b') : CONSONANTS[c];
      // ज्ञ is said "gy" (यज्ञ Yagya, ज्ञानेन्द्र Gyanendra).
      if (c === 'ञ' && afterVirama && last.cons === 'ज') { last.latin = 'g'; latin = 'y'; }
      units.push({ latin, vowel: 'a', cons: c, afterVirama, tail: '' });
    } else if (SIGNS[c] !== undefined && last && last.cons) {
      last.vowel = 'sign';
      last.tail += SIGNS[c];
    } else if (c === VIRAMA && last && last.cons) {
      last.vowel = 'none';
    } else if (NASAL.has(c) && last) {
      // Before ह the nasal is "ng" (सिंह Singh); otherwise "n" (शंकर Shankar).
      const next = chars[i + 1];
      last.tail += (last.vowel === 'a' ? 'a' : '') + (next === 'ह' ? 'ng' : 'n');
      if (last.vowel === 'a') last.vowel = 'sign';
    } else if (c === 'ः' && last) {
      last.tail += (last.vowel === 'a' ? 'a' : '') + 'h';
      if (last.vowel === 'a') last.vowel = 'sign';
    } else if (VOWELS[c] !== undefined) {
      units.push({ latin: VOWELS[c], vowel: 'free', cons: '', afterVirama: false, tail: '' });
    } else if (DIGITS.includes(c)) {
      units.push({ latin: String(DIGITS.indexOf(c)), vowel: 'free', cons: '', afterVirama: false, tail: '' });
    } else {
      units.push({ latin: c, vowel: 'free', cons: '', afterVirama: false, tail: '' });
    }
  }
  const hasVowel = (u: Unit | undefined) => !!u && (u.vowel === 'a' || u.vowel === 'sign' || u.vowel === 'free');
  // The final "a" goes, except after a conjunct or ya (मिश्र Mishra, सूर्य Surya).
  const end = units[units.length - 1];
  if (end && end.vowel === 'a' && units.length > 1 && !end.afterVirama && end.cons !== 'य') {
    end.vowel = 'none';
    // A final व is "v" (यादव Yadav, माधव Madhav).
    if (end.cons === 'व') end.latin = 'v';
  }
  // Inside a word, an "a" goes before a syllable with its own vowel sign (जनकपुर Janakpur), right to left, never
  // making a cluster of three consonants. Compounds are beyond a rule like this: where it is unsure the "a" stays
  // (शेरबहादुर Sherabahadur), which reads better than a wrong cut.
  for (let i = units.length - 2; i >= 1; i--) {
    const u = units[i];
    if (u.vowel !== 'a' || u.afterVirama || u.cons === 'य') continue;
    const prev = units[i - 1];
    const next = units[i + 1];
    if (!hasVowel(prev) || !next?.cons || next.vowel !== 'sign') continue;
    if (prev.vowel === 'a' && i >= 2 && !hasVowel(units[i - 2])) continue;
    if (i + 2 < units.length && units[i + 1].vowel === 'none') continue;
    u.vowel = 'none';
  }
  return units.map((u) => u.latin + (u.vowel === 'a' ? 'a' : '') + u.tail).join('');
}

/**
 * Name parts that are often written joined to the one before (शेरबहादुर, रामचन्द्र, पुष्पकमल): split off first, so
 * each half is read as a word of its own and comes out as people write it (Sherbahadur, Ramchandra, Pushpakamal).
 */
const ENDINGS = ['बहादुर', 'कुमार', 'कुमारी', 'प्रसाद', 'चन्द्र', 'नारायण', 'बाबु', 'नाथ', 'देवी', 'लाल', 'राज', 'मान', 'कमल', 'कान्त', 'ध्वज', 'जंग', 'जङ्ग', 'मणि', 'हरि', 'दत्त', 'शंकर', 'शङ्कर'];

/** Latin letters as Nepali writes their names, for initials (एम.के. M.K.). */
const LETTER_NAMES: Record<string, string> = {
  ए: 'A', बी: 'B', सी: 'C', डी: 'D', ई: 'E', एफ: 'F', जी: 'G', एच: 'H', आई: 'I', जे: 'J', के: 'K', एल: 'L', एम: 'M', एन: 'N',
  ओ: 'O', पी: 'P', क्यू: 'Q', आर: 'R', एस: 'S', टी: 'T', यू: 'U', भी: 'V', डब्लु: 'W', एक्स: 'X', वाई: 'Y', जेड: 'Z',
};

function nameWord(w: string): string {
  // Initials written with dots (के.पी. KP): each letter's sound, as an initial.
  if (w === 'डा.' || w === 'डा') return 'Dr.';
  if (w.includes('.')) {
    const parts = w.split('.').filter(Boolean);
    if (parts.every((p) => [...p].length <= 3)) return parts.map((p) => `${LETTER_NAMES[p] ?? word(p).charAt(0).toUpperCase()}.`).join('');
    return parts.map((p) => word(p)).join('.');
  }
  for (const e of ENDINGS) {
    if (w.length > e.length + 1 && w.endsWith(e)) return word(w.slice(0, -e.length)) + word(e).toLowerCase();
  }
  return word(w);
}

/** A Nepali name in Latin letters, each word capitalised. Latin text passes through unchanged. */
export function romanise(name: string): string {
  return name
    .split(/(\s+|-)/)
    .map((part) => (/[ऀ-ॿ]/.test(part) ? nameWord(part) : part))
    .join('')
    // Marks a typo left with nothing to sit on.
    .replace(/[\u0900-\u097F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|[\s([-])([a-z])/g, (_, p: string, l: string) => p + l.toUpperCase());
}

/** For addresses: lower case, letters and digits, words joined by hyphens. */
export function slugify(s: string): string {
  return romanise(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
