/** The 2015 Gorkha sequence: the committed table and its rules. */
import data from './index.json';
import type { GorkhaQuake } from './rules';

const file = data as unknown as { built: string; quakes: GorkhaQuake[] };
export const GORKHA_QUAKES = file.quakes;
/** The day the catalogue was read. */
export const GORKHA_BUILT = file.built;
export * from './rules';
