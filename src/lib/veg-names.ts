/**
 * English names for the Kalimati market's commodities that are not among
 * the staples (those are in `VEG_STAPLES`, whose labels are history keys and
 * must not change). The board publishes its table in Nepali; these names are
 * OnNepal's, written beside the board's own, never in place of them. Where
 * a Nepali name has no settled English one, or we are not sure of it, it is
 * written as it sounds (Barela, Chhyapi, Tate simi, the fish) and not guessed
 * at. The names were checked by a second reader in December 2026; the
 * board's own English list could not be reached to compare.
 *
 * Keys are the board's spellings exactly as its table has them, odd ones
 * included; matching ignores spaces and invisible joiners. A name the board
 * adds or respells simply has no English until it is added here.
 */
import { VEG_STAPLES } from './open-data';

export const VEG_OTHER_ENGLISH: Record<string, string> = {
  "गोलभेडा सानो(टनेल)": "Tomato, small (tunnel)",
  "रातो आलु(गोलो)": "Potato, red (round)",
  "मकै बोडी": "Cowpea, short (makai bodi)",
  "मटरकोशा": "Green peas",
  "घिउ सिमी(लोकल)": "French beans (local)",
  "घिउ सिमी(हाइब्रीड)": "French beans (hybrid)",
  "घिउ सिमी(राजमा)": "French beans (rajma)",
  "टाटे सिमी": "Tate simi (flat beans)",
  "तितो करेला": "Bitter gourd",
  "लौका": "Bottle gourd",
  "परवर(लोकल)": "Pointed gourd (local)",
  "परवर(तराई)": "Pointed gourd (Terai)",
  "घिरौला": "Sponge gourd",
  "फर्सी पाकेको": "Pumpkin, ripe",
  "फर्सी हरियो(लाम्चो)": "Squash, green (long)",
  "हरियो फर्सी(डल्लो)": "Squash, green (round)",
  "भिण्डी": "Okra",
  "सखरखण्ड": "Sweet potato",
  "बरेला": "Barela",
  "पिंडालू": "Taro",
  "स्कूस": "Chayote",
  "रायो साग": "Mustard greens (rayo)",
  "पालूगो साग": "Spinach",
  "चमसूरको साग": "Garden cress",
  "तोरीको साग": "Rapeseed greens (tori)",
  "मेथीको साग": "Fenugreek leaves",
  "प्याज हरियो": "Spring onion",
  "बकूला": "Broad beans",
  "तरुल": "Yam",
  "च्याउ(कन्य)": "Mushroom (oyster)",
  "च्याउ(डल्ले)": "Mushroom (button)",
  "राजा च्याउ": "King oyster mushroom",
  "सिताके च्याउ": "Shiitake mushroom",
  "चुकुन्दर": "Beetroot",
  "सजिवन": "Drumstick (sajiwan)",
  "जिरीको साग": "Lettuce",
  "सेलरी": "Celery",
  "पार्सले": "Parsley",
  "सौफको साग": "Fennel leaves",
  "पुदीना": "Mint",
  "इमली": "Tamarind",
  "तामा": "Bamboo shoots",
  "तोफु": "Tofu",
  "गुन्दुक": "Gundruk (fermented greens)",
  "रुख टमाटर": "Tree tomato (tamarillo)",
  "स्याउ(फूजी)": "Apple (Fuji)",
  "स्याउ(जुम्ला)": "Apple (Jumla)",
  "स्याउ(मुस्ताङ्ग)": "Apple (Mustang)",
  "केरा(नेपाली)": "Banana (Nepali)",
  "केरा(मालभोग)": "Banana (Malbhog)",
  "अनार": "Pomegranate",
  "अंगुर(हरियो)": "Grapes (green)",
  "अंगुर(कालो)": "Grapes (black)",
  "सुन्तला(नेपाली)": "Mandarin orange (Nepali)",
  "सुन्तला(भारतीय)": "Mandarin orange (Indian)",
  "तरबुजा(हरियो)": "Watermelon (green)",
  "मौसम": "Mosambi (sweet lime)",
  "जुनार": "Junar (sweet orange)",
  "भुई कटहर": "Pineapple",
  "काक्रो(लोकल)": "Cucumber (local)",
  "काक्रो(हाइब्रीड)": "Cucumber (hybrid)",
  "काक्रो(लोकलक्रस)": "Cucumber (local cross)",
  "निबुवा": "Nibuwa (lemon)",
  "नासपाती(चाइनिज)": "Pear (Chinese)",
  "मेवा(नेपाली)": "Papaya (Nepali)",
  "मेवा(भारतीय)": "Papaya (Indian)",
  "अम्बा": "Guava",
  "लप्सी": "Lapsi (Nepali hog plum)",
  "स्ट्रबेरी भुईऐसेलु": "Strawberry",
  "किवि": "Kiwi",
  "शरीफा": "Custard apple",
  "आभोकाडो": "Avocado",
  "अमला": "Amla (Indian gooseberry)",
  "नरिवल(काँचो)": "Coconut (fresh)",
  "नरिवल(हरियो)": "Coconut (green)",
  "ड्रागन फ्रुट(नेपाली)": "Dragon fruit (Nepali)",
  "खु्र्सानी सुकेको": "Chili, dried",
  "भेडे खु्र्सानी": "Capsicum (bell pepper)",
  "लसुन हरियो": "Green garlic",
  "हरियो धनिया": "Coriander leaves",
  "छ्यापी सुकेको": "Chhyapi, dried",
  "छ्यापी हरियो": "Chhyapi, green",
  "माछा सुकेको": "Fish, dried",
  "ताजा माछा(रहु)": "Fish, fresh (rohu)",
  "ताजा माछा(बचुवा)": "Fish, fresh (bachuwa)",
  "ताजा माछा(छडी)": "Fish, fresh (chhadi)",
};

/**
 * Staples whose stored label is loose. The label cannot change (it is the key the price history is kept
 * under), so the better name is given here and shown in its place.
 */
export const VEG_STAPLE_SHOWN: Record<string, string> = {
  // Kagati is a lime; nibuwa is the lemon.
  'कागती': 'Lime (kagati)',
};

export const VEG_NAMES_NOTE = 'English names are OnNepal\'s, added beside the market board\'s Nepali ones. A few that have no settled English name are written as they sound.';

/** Spaces, zero-width joiners and the like are not part of a name. */
const squash = (s: string) => s.replace(/[\s\u200b-\u200d\ufeff]/g, '');
const BY_KEY = new Map([...Object.entries(VEG_STAPLES), ...Object.entries(VEG_OTHER_ENGLISH), ...Object.entries(VEG_STAPLE_SHOWN)].map(([np, en]) => [squash(np), en]));

/** The English name for one of the board's commodities, or null when there is none yet. */
export function vegEnglish(nepaliName: string): string | null {
  return BY_KEY.get(squash(nepaliName)) ?? null;
}

/** The board's units in English: its table writes "kg" five ways. */
export function vegUnit(unit: string): string | null {
  const u = squash(unit).replace(/\./g, '');
  if (u === 'केजी') return 'kg';
  if (u === 'दर्जन') return 'dozen';
  if (u === 'प्रतिगोटा') return 'each';
  return null;
}

/** The rows whose English or Nepali name holds what was typed; all of them for nothing typed. */
export function filterVeg<T extends { name: string; en?: string | null }>(rows: readonly T[], typed: string): T[] {
  const q = typed.trim().toLowerCase();
  if (!q) return [...rows];
  const nq = squash(q);
  return rows.filter((r) => (r.en ?? '').toLowerCase().includes(q) || squash(r.name).includes(nq));
}
