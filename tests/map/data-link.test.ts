import { describe, expect, it } from 'vitest';
import { DATA_LINK_MAX, dataLinkFromHash, dataLinkUrl, hasDataLink, packDataLink, unpackDataLink, withoutDataLink, type DataLink } from '@/lib/map/data-link';

const table: DataLink = { text: 'District\tSchools\nKaski\t412\nChitwan\t388\nकाठमाडौं\t1,020', file: 'schools.csv', nameCol: 0, valueCol: 1, labelCol: null, k: 4, method: 'equal' };

describe('data link', () => {
  it('carries a table, Nepali included, and its settings there and back', async () => {
    const packed = await packDataLink(table);
    expect(packed).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await unpackDataLink(packed!)).toEqual(table);
  });

  it('refuses a table too large for a link', async () => {
    // Random digits do not compress much.
    let big = 'lat,lon,v\n';
    for (let i = 0; i < 6000; i++) big += `${(27 + Math.random()).toFixed(6)},${(84 + Math.random()).toFixed(6)},${Math.random()}\n`;
    expect(await packDataLink({ ...table, text: big })).toBeNull();
    expect(DATA_LINK_MAX).toBe(30_000);
  });

  it('reads nothing from a value that is not one of ours', async () => {
    for (const v of ['', 'abc', '!!!', 'A'.repeat(DATA_LINK_MAX + 1)]) expect(await unpackDataLink(v)).toBeNull();
  });

  it('keeps settings in range', async () => {
    const odd = await packDataLink({ ...table, k: 9 as number, valueCol: -1 as number });
    const back = await unpackDataLink(odd!);
    expect(back?.k).toBe(5);
    expect(back?.valueCol).toBeNull();
  });

  it('lets the table guess its own district column when the link names none', async () => {
    const back = await unpackDataLink((await packDataLink({ ...table, nameCol: null }))!);
    expect(back?.nameCol).toBeNull();
  });

  it('stops unpacking a link that would swell past the limit', async () => {
    // A small link that unpacks to millions of characters.
    const bomb = await packDataLink({ ...table, text: 'a,'.repeat(3_000_000) });
    expect(bomb).not.toBeNull();
    expect(await unpackDataLink(bomb!)).toBeNull();
  });

  it('finds, strips and writes the data part of a fragment', () => {
    expect(dataLinkFromHash('#map=7/28/84/0/0&b=streets&data=xyz')).toBe('xyz');
    expect(dataLinkFromHash('#map=7/28/84/0/0')).toBeNull();
    expect(hasDataLink('#data=')).toBe(false);
    expect(withoutDataLink('#map=7/28/84/0/0&data=xyz&o=districts')).toBe('map=7/28/84/0/0&o=districts');
    expect(dataLinkUrl('https://onnepal.com', '/map', '#map=7/28/84/0/0&data=old', 'new')).toBe('https://onnepal.com/map#map=7/28/84/0/0&data=new');
    expect(dataLinkUrl('https://onnepal.com', '/map', '', 'new')).toBe('https://onnepal.com/map#data=new');
  });
});
