/**
 * Where the river-flow model is read: one cell of its 5 km grid on each of
 * Nepal's main rivers, near a well-known place on it. Each cell was chosen
 * by hand: the model's cells around the place were compared, and the one
 * kept is the nearest whose yearly mean flow matches the river's known size
 * (a cell one step off is often a side stream carrying a fiftieth as much).
 * Coordinates are the cell's centre, so they are a few kilometres from the
 * place named. Changing one means choosing again, and rebuilding the
 * normals (scripts/data/build-river-normals.ts).
 *
 * A river is only listed if the model's cell behaves like it in both
 * seasons. The Kankai is left out for that reason: the cell that carries its
 * monsoon flow falls to a fifth of a cubic metre a second in winter, and the
 * one beside it carries a third of the river's monsoon flow. Rain-fed rivers
 * of the hills (Bagmati, Kamala, West Rapti, Babai, Tinau) are the model's
 * weakest; the page says a model can be well out on any one river.
 */
export type RiverBasin = 'Koshi' | 'Gandaki' | 'Karnali' | 'Mahakali' | 'Rivers of the hills';

export interface RiverPoint {
  id: string;
  river: string;
  riverNe: string;
  /** The place the cell is near. */
  place: string;
  basin: RiverBasin;
  lat: number;
  lon: number;
}

export const RIVER_BASINS: RiverBasin[] = ['Koshi', 'Gandaki', 'Karnali', 'Mahakali', 'Rivers of the hills'];

export const RIVER_POINTS: RiverPoint[] = [
  { id: 'koshi', river: 'Koshi', riverNe: 'कोशी', place: 'Chatara', basin: 'Koshi', lat: 26.875, lon: 87.125 },
  { id: 'arun', river: 'Arun', riverNe: 'अरुण', place: 'Tumlingtar', basin: 'Koshi', lat: 27.325, lon: 87.125 },
  { id: 'tamor', river: 'Tamor', riverNe: 'तमोर', place: 'Mulghat', basin: 'Koshi', lat: 26.925, lon: 87.325 },
  { id: 'sunkoshi', river: 'Sun Koshi', riverNe: 'सुनकोशी', place: 'Khurkot', basin: 'Koshi', lat: 27.275, lon: 86.025 },
  { id: 'dudhkoshi', river: 'Dudh Koshi', riverNe: 'दूधकोशी', place: 'Rabuwa Bazar', basin: 'Koshi', lat: 27.275, lon: 86.625 },
  { id: 'tamakoshi', river: 'Tama Koshi', riverNe: 'तामाकोशी', place: 'Busti', basin: 'Koshi', lat: 27.625, lon: 86.025 },
  { id: 'narayani', river: 'Narayani', riverNe: 'नारायणी', place: 'Narayanghat', basin: 'Gandaki', lat: 27.725, lon: 84.375 },
  { id: 'kaligandaki', river: 'Kali Gandaki', riverNe: 'कालीगण्डकी', place: 'Ramdi', basin: 'Gandaki', lat: 27.925, lon: 83.625 },
  { id: 'trishuli', river: 'Trishuli', riverNe: 'त्रिशूली', place: 'Betrawati', basin: 'Gandaki', lat: 27.975, lon: 85.125 },
  { id: 'marsyangdi', river: 'Marsyangdi', riverNe: 'मर्स्याङ्दी', place: 'Bimalnagar', basin: 'Gandaki', lat: 27.925, lon: 84.425 },
  { id: 'budhigandaki', river: 'Budhi Gandaki', riverNe: 'बुढीगण्डकी', place: 'Arughat', basin: 'Gandaki', lat: 28.025, lon: 84.775 },
  { id: 'karnali', river: 'Karnali', riverNe: 'कर्णाली', place: 'Chisapani', basin: 'Karnali', lat: 28.625, lon: 81.225 },
  { id: 'bheri', river: 'Bheri', riverNe: 'भेरी', place: 'Jamu', basin: 'Karnali', lat: 28.775, lon: 81.325 },
  { id: 'westseti', river: 'West Seti', riverNe: 'पश्चिम सेती', place: 'Dipayal', basin: 'Karnali', lat: 29.225, lon: 80.925 },
  { id: 'mahakali', river: 'Mahakali', riverNe: 'महाकाली', place: 'Banbasa', basin: 'Mahakali', lat: 28.975, lon: 80.075 },
  { id: 'bagmati', river: 'Bagmati', riverNe: 'बागमती', place: 'Karmaiya', basin: 'Rivers of the hills', lat: 27.175, lon: 85.475 },
  { id: 'kamala', river: 'Kamala', riverNe: 'कमला', place: 'Titriya', basin: 'Rivers of the hills', lat: 26.925, lon: 86.175 },
  { id: 'westrapti', river: 'West Rapti', riverNe: 'पश्चिम राप्ती', place: 'Kusum', basin: 'Rivers of the hills', lat: 27.975, lon: 82.125 },
  { id: 'babai', river: 'Babai', riverNe: 'बबई', place: 'Chepang', basin: 'Rivers of the hills', lat: 28.325, lon: 81.725 },
  { id: 'tinau', river: 'Tinau', riverNe: 'तिनाउ', place: 'Butwal', basin: 'Rivers of the hills', lat: 27.675, lon: 83.425 },
];
