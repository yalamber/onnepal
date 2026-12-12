/**
 * The rivers as the page, the JSON and the map show them: each point with
 * its flows, its one-line summary and the model's own yardsticks. Points
 * whose latest day is more than two days old are left out: an old flow is
 * not "now". Server and browser safe (the normals are a small JSON).
 */
import normalsFile from './normals.json';
import { RIVER_POINTS, type RiverPoint } from './points';
import { isCurrent, summarise, type RiverFlow, type RiverNormal, type RiverNormals, type RiverSummary } from './index';

export const RIVER_NORMALS = normalsFile as unknown as RiverNormals & { built: string };

export interface RiverRow { point: RiverPoint; flow: RiverFlow; summary: RiverSummary; normal: RiverNormal | null }

export function riverRows(flows: RiverFlow[] | null | undefined, today: string, normals: RiverNormals = RIVER_NORMALS): RiverRow[] {
  const byId = new Map((flows ?? []).map((f) => [f.id, f]));
  const rows: RiverRow[] = [];
  for (const point of RIVER_POINTS) {
    const flow = byId.get(point.id);
    if (!flow || !isCurrent(flow, today)) continue;
    rows.push({ point, flow, summary: summarise(flow, normals), normal: normals.points[point.id] ?? null });
  }
  return rows;
}
