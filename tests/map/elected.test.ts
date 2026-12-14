import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { LOCAL } from '@/lib/elections';
import { NONE, OTHER, PARTY_GROUPS, electedFill, electedKey, electedPopup, groupColor, levelKey, partyGroup, type ElectedEnvelope } from '@/lib/map/elected';

describe('the Elected layer', () => {
  test('every local level with a result is named as the tiles name it', () => {
    // The overlay tiles and this file are built from the same boundary files.
    const outlines = JSON.parse(readFileSync('public/map-assets/locallevels-all.json', 'utf8')) as { levels: Array<{ name: string; district: string }> };
    const inTiles = new Set(outlines.levels.map((l) => levelKey(l.district, l.name)));
    const missing = LOCAL.levels.filter((l) => !inTiles.has(levelKey(l.district, l.boundaryName ?? l.name))).map((l) => `${l.district}|${l.name}`);
    expect(missing).toEqual([]);
  });

  test('parties keep their colours; the rest are "other"', () => {
    expect(partyGroup('Nepali Congress')).toBe('nc');
    expect(partyGroup('Nepal Communist Party (UML)')).toBe('uml');
    expect(partyGroup('CPN-UML')).toBe('uml');
    expect(partyGroup('Rastriya Prajatantra Party')).toBe(OTHER.key);
    expect(partyGroup('')).toBe(NONE.key);
    expect(new Set(PARTY_GROUPS.map((g) => g.color)).size).toBe(PARTY_GROUPS.length);
    // Every head elected in 2022 falls in a group, and the six named parties and independents cover most of them.
    const heads = LOCAL.levels.map((l) => l.heads.find((h) => h.post === 'Mayor' || h.post === 'Chair')!);
    const named = heads.filter((h) => partyGroup(h.partyEn) !== OTHER.key).length;
    expect(named / heads.length).toBeGreaterThan(0.95);
  });

  const env: ElectedEnvelope = {
    asOf: '2026-12-15', source: 'x', counts: { nc: 1, none: 1 },
    levels: {
      'Kathmandu|Kathmandu': { title: 'Kathmandu Metropolitan City', group: 'nc', head: { name: 'A B', party: 'Nepali Congress', href: null, how: 'Elected' }, headPost: 'Mayor', deputy: null, deputyPost: 'Deputy mayor', headOffice: 'kathmandu-kathmandu-mayor', deputyOffice: 'kathmandu-kathmandu-deputy-mayor', changed: true },
    },
  };

  test('the fill matches on district and name', () => {
    expect(electedFill(env)).toEqual(['match', ['concat', ['get', 'district'], '|', ['get', 'name']], 'Kathmandu|Kathmandu', groupColor('nc'), NONE.color]);
  });

  test('the popup names the head and deputy, and says when it is as recorded', () => {
    const p = electedPopup({ name: 'Kathmandu', district: 'Kathmandu' }, env);
    expect(p.rows).toEqual([['Mayor', 'A B, Nepali Congress'], ['Deputy mayor', 'no one recorded']]);
    expect(p.subtitle).toMatch(/As recorded/);
    expect(electedPopup({ name: 'Nowhere', district: 'X' }, env).subtitle).toMatch(/No election result/);
  });

  test('the key lists colours by count, other and none last', () => {
    expect(electedKey(env).map((r) => r.label)).toEqual(['Nepali Congress', 'No one recorded']);
  });
});
