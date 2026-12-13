/**
 * Line simplification for outlines drawn small (district and local-level shapes). Used by the build
 * scripts; pure.
 */
import type { LngLat } from './geo';

/** Douglas–Peucker, in degrees: enough for an outline drawn a few hundred pixels wide. */
export function simplify(line: LngLat[], tolerance: number): LngLat[] {
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, line.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = line[a];
    const [bx, by] = line[b];
    const len = Math.hypot(bx - ax, by - ay) || 1e-12;
    let far = -1;
    let most = tolerance;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((by - ay) * line[i][0] - (bx - ax) * line[i][1] + bx * ay - by * ax) / len;
      if (d > most) { most = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return line.filter((_, i) => keep[i]);
}

/** A closed ring has no first-to-last line to measure from: simplified as two halves, split at its farthest point. */
export function simplifyRing(ring: LngLat[], tolerance: number): LngLat[] {
  if (ring.length < 8) return ring;
  let far = 1;
  for (let i = 1; i < ring.length - 1; i++) if (Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]) > Math.hypot(ring[far][0] - ring[0][0], ring[far][1] - ring[0][1])) far = i;
  return [...simplify(ring.slice(0, far + 1), tolerance), ...simplify(ring.slice(far), tolerance).slice(1)];
}
