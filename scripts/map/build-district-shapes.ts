/**
 * Writes public/map-assets/districts-all.json: every district's simplified outline in one file, with its
 * name and province, for drawing the whole country at once ("Put your own data on the map", /map-your-data).
 *
 *   npx --yes tsx scripts/map/build-district-shapes.ts
 *
 * Reads the per-district outlines and facts that scripts/map/build-districts.ts writes: run it again after
 * that script. Fails unless all 77 districts are there.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import facts from '../../src/lib/districts/index.json';

const districts = facts.districts.map((d) => {
  const { sections } = JSON.parse(readFileSync(`public/map-assets/districts/${d.slug}.json`, 'utf8')) as { sections: string[] };
  return { slug: d.slug, name: d.name, province: d.province, sections };
});
if (districts.length !== 77) throw new Error(`Expected 77 districts, found ${districts.length}`);
writeFileSync('public/map-assets/districts-all.json', JSON.stringify({
  source: 'District outlines: Open Knowledge Nepal (MIT), after the Survey Department; simplified by OnNepal',
  districts,
}));
console.log(`Wrote ${districts.length} districts`);
