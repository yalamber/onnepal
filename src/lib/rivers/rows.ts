/**
 * The rivers as the page, the JSON and the map show them: each point with
 * its flows, its one-line summary and the model's own yardsticks. Points
 * whose latest day is more than two days old are left out: an old flow is
 * not "now"; forecast days that have already passed are dropped; and a
 * yardstick worked out for another cell is not used. Server and browser
 * safe (the normals are a small JSON).
 */
import normalsFile from './normals.json';
import { RIVER_POINTS, type RiverPoint } from './points';
import { asOf, isCurrent, summarise, type RiverFlow, type RiverNormal, type RiverNormals, type RiverSummary } from './index';

export const RIVER_NORMALS = normalsFile as unknown as RiverNormals & { built: string };

export interface RiverRow { point: RiverPoint; flow: RiverFlow; summary: RiverSummary; normal: RiverNormal | null }

/** Only the yardsticks that belong to the cells now in use. */
export function normalsFor(points: RiverPoint[], normals: RiverNormals): RiverNormals {
  const kept: RiverNormals['points'] = {};
  for (const p of points) {
    const n = normals.points[p.id];
    if (n && Math.abs(n.lat - p.lat) < 0.001 && Math.abs(n.lon - p.lon) < 0.001) kept[p.id] = n;
  }
  return { from: normals.from, to: normals.to, points: kept };
}

export function riverRows(flows: RiverFlow[] | null | undefined, today: string, normals: RiverNormals = RIVER_NORMALS): RiverRow[] {
  const byId = new Map((flows ?? []).map((f) => [f.id, f]));
  const valid = normalsFor(RIVER_POINTS, normals);
  const rows: RiverRow[] = [];
  for (const point of RIVER_POINTS) {
    const stored = byId.get(point.id);
    if (!stored || !isCurrent(stored, today)) continue;
    const flow = asOf(stored, today);
    rows.push({ point, flow, summary: summarise(flow, valid), normal: valid.points[point.id] ?? null });
  }
  return rows;
}
