/**
 * One district's side of a comparison, from the tables the worker holds (server only: it reads the district
 * index, the hospitals list, the treks and the town table). Used by /districts/compare and its JSON twin,
 * which the map's "Compare" tool reads.
 */
import { districtBySlug, districtTowns, districtTreks } from './index';
import { districtPopulation } from '../population';
import { hospitalsIn } from '../hospitals';
import type { CompareSide } from './compare';

export function compareSide(slug: string): CompareSide | null {
  const facts = districtBySlug(slug);
  if (!facts) return null;
  return {
    facts,
    people: districtPopulation(facts.name),
    hospitals: hospitalsIn(facts.name).length,
    treks: districtTreks(facts.name).length,
    towns: districtTowns(facts.name).length,
  };
}
