import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { LOCAL } from '@/lib/elections';
import { HOUSE_KEY, LOCAL_KEY, NONE, OTHER, PARTY_GROUPS, electedFill, electedKey, electedPopup, groupColor, houseFill, housePopup, keyGroups, levelKey, partyGroup, type ElectedEnvelope } from '@/lib/map/elected';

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

describe('the House layer', () => {
  test('every constituency outline is a constituency with results, and the reverse', async () => {
    const { HOR } = await import('@/lib/elections');
    const shapes = JSON.parse(readFileSync('public/map-assets/constituencies.json', 'utf8')) as { features: Array<{ properties: { slug: string } }> };
    expect(shapes.features.map((f) => f.properties.slug).sort()).toEqual(HOR.constituencies.map((c) => c.slug).sort());
  });

  test('the parties that won constituencies in 2026 have their own colours, bar the smallest', async () => {
    const { HOR } = await import('@/lib/elections');
    const groups = HOR.constituencies.map((c) => partyGroup(c.winner?.partyEn));
    expect(groups.filter((g) => g === OTHER.key).length).toBeLessThanOrEqual(5);
    expect(groups.filter((g) => g === 'rsp').length).toBe(125);
  });

  test('the fill matches on slug; the popup names the member', () => {
    const env = { asOf: 'x', source: 'x', counts: {}, members: { 'jhapa-5': { name: 'A B', party: 'Rastriya Swatantra Party', group: 'rsp', href: null, how: 'Elected', changed: false }, 'jhapa-1': null } };
    expect(houseFill(env)).toEqual(['match', ['get', 'slug'], 'jhapa-5', groupColor('rsp'), 'jhapa-1', NONE.color, NONE.color]);
    const p = housePopup({ slug: 'jhapa-5', name: 'Jhapa-5', district: 'Jhapa' }, env);
    expect(p.rows[0]).toEqual(['Member', 'A B, Rastriya Swatantra Party']);
    expect(p.link.href).toBe('/offices/house-jhapa-5');
  });

  test('each key lists its parties, then other and none', () => {
    expect(keyGroups(HOUSE_KEY).map((g) => g.key)).toEqual(['rsp', 'nc', 'uml', 'ncp', 'ind', 'other', 'none']);
    expect(new Set(keyGroups(LOCAL_KEY).map((g) => g.color)).size).toBe(LOCAL_KEY.length + 2);
  });
});
