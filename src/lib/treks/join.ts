/**
 * OpenStreetMap stores a trek as an unordered bag of path pieces. These
 * functions turn that bag into as few continuous lines ("sections") as the
 * data honestly supports, and say how complete the result is.
 */
import { haversineMeters, lineLengthMeters, type LngLat } from '@/lib/map/geo';

const key = (p: LngLat) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;

type End = { line: number; atStart: boolean };

/** Every line's two ends, grouped by position. */
function endsByPoint(lines: LngLat[][]): Map<string, End[]> {
  const ends = new Map<string, End[]>();
  lines.forEach((l, i) => {
    for (const atStart of [true, false]) {
      const k = key(atStart ? l[0] : l[l.length - 1]);
      const list = ends.get(k);
      if (list) list.push({ line: i, atStart });
      else ends.set(k, [{ line: i, atStart }]);
    }
  });
  return ends;
}

/** Join line `a` (ending at the meeting point) to line `b` (starting there). */
function splice(lines: LngLat[][], a: End, b: End, dropShared: boolean): LngLat[][] {
  const first = a.atStart ? [...lines[a.line]].reverse() : lines[a.line];
  const second = b.atStart ? lines[b.line] : [...lines[b.line]].reverse();
  const merged = [...first, ...(dropShared ? second.slice(1) : second)];
  return [...lines.filter((_, i) => i !== a.line && i !== b.line), merged];
}

/**
 * Join pieces into sections, longest first. Pieces are joined where exactly
 * two ends meet, then where two otherwise-free ends are within `gapMeters`.
 * A point where three or more ends meet is a junction and is never joined
 * through: choosing a "main" way through it would be a guess.
 */
export function joinPieces(parts: LngLat[][], gapMeters = 30): LngLat[][] {
  const seen = new Set<string>();
  let lines: LngLat[][] = [];
  for (const p of parts) {
    if (p.length < 2) continue;
    const forward = p.map(key).join(';');
    if (seen.has(forward)) continue;
    seen.add(forward);
    seen.add([...p].reverse().map(key).join(';'));
    lines.push(p);
  }

  for (let guard = 0; guard < 100_000; guard++) {
    const ends = endsByPoint(lines);

    // 1. Exactly two ends of different lines at the same point.
    let joined = false;
    for (const list of ends.values()) {
      if (list.length === 2 && list[0].line !== list[1].line) {
        lines = splice(lines, list[0], list[1], true);
        joined = true;
        break;
      }
    }
    if (joined) continue;

    // 2. The closest pair of free ends (alone at their point) within the gap.
    const free: Array<End & { pt: LngLat }> = [];
    for (const list of ends.values()) {
      if (list.length !== 1) continue;
      const e = list[0];
      const l = lines[e.line];
      free.push({ ...e, pt: e.atStart ? l[0] : l[l.length - 1] });
    }
    let best: { a: End; b: End; d: number } | null = null;
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        if (free[i].line === free[j].line) continue;
        const d = haversineMeters(free[i].pt, free[j].pt);
        if (d <= gapMeters && (!best || d < best.d)) best = { a: free[i], b: free[j], d };
      }
    }
    if (!best) break;
    lines = splice(lines, best.a, best.b, false);
  }

  return lines.sort((a, b) => lineLengthMeters(b) - lineLengthMeters(a));
}

/**
 * Cut out short there-and-back side steps: places where a line walks up to
 * `maxMeters` away, turns round and comes back along exactly the same points
 * (a router does this to touch a village's marker). Longer retraces are part
 * of the trek (out to a viewpoint and back) and are kept.
 */
export function removeSpurs(points: LngLat[], maxMeters = 150): LngLat[] {
  const same = (a: LngLat, b: LngLat) => haversineMeters(a, b) < 1;
  let out = points;
  for (let guard = 0; guard < 10_000; guard++) {
    let cut: [number, number] | null = null;
    for (let i = 1; i < out.length - 1 && !cut; i++) {
      if (!same(out[i - 1], out[i + 1])) continue; // not a turnaround
      let k = 1;
      while (i - k - 1 >= 0 && i + k + 1 < out.length && same(out[i - k - 1], out[i + k + 1])) k++;
      if (lineLengthMeters(out.slice(i - k, i + 1)) <= maxMeters) cut = [i - k, i + k];
      else i += k; // a long retrace: leave it and look past it
    }
    if (!cut) return out;
    out = [...out.slice(0, cut[0] + 1), ...out.slice(cut[1] + 1)];
  }
  return out;
}

export type Completeness = 'one-line' | 'sections' | 'fragmentary';

/** How whole the mapped trek is, from its sections (longest first or not). */
export function completeness(sections: LngLat[][]): Completeness {
  if (sections.length <= 1) return 'one-line';
  if (sections.length <= 5) return 'sections';
  const lengths = sections.map(lineLengthMeters);
  const total = lengths.reduce((s, n) => s + n, 0);
  return total > 0 && Math.max(...lengths) / total >= 0.6 ? 'sections' : 'fragmentary';
}

/** Fraction (0–1) of the sections' length that lies inside an area. */
export function shareInside(sections: LngLat[][], inside: (lon: number, lat: number) => boolean): number {
  let total = 0;
  let within = 0;
  for (const s of sections) {
    for (let i = 1; i < s.length; i++) {
      const d = haversineMeters(s[i - 1], s[i]);
      total += d;
      if (inside((s[i - 1][0] + s[i][0]) / 2, (s[i - 1][1] + s[i][1]) / 2)) within += d;
    }
  }
  return total === 0 ? 0 : within / total;
}
