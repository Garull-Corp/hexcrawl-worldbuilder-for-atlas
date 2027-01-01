// The roads as they are drawn, cut into one stretch for each step from hex to hex, so that a party on the road can keep to it.
import { key } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import type { Spot } from '../generator/types';

export type Point = [x: number, z: number];
/** ways: from 'q,r|q,r' to the road between those two hexes, both ways round. stops: where in a hex a road party stands. */
export interface Roads { ways: Map<string, Point[]>; stops: Map<string, Point> }
export const noRoads = (): Roads => ({ ways: new Map(), stops: new Map() });

const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Finds each step of the paths on the drawn lines. The lines come in no order, and roads that share a stretch have it drawn once. */
export function layRoads(L: Lattice, { ways, stops }: Roads, paths: Spot[][], lines: number[][][]) {
  for (const path of paths) for (let i = 1; i < path.length; i++) {
    const a = key(...path[i - 1]), b = key(...path[i]); if (ways.has(a + '|' + b)) continue;
    const A = stops.get(a) || L.hexCentre(...path[i - 1]), B = stops.get(b) || L.hexCentre(...path[i]); let best: Point[] = null, miss = 45; // about as far as a hex reaches
    for (const line of lines) {
      let m = 0, n = 0; line.forEach((p, j) => { if (far(p, A) < far(line[m], A)) m = j; if (far(p, B) < far(line[n], B)) n = j; });
      const off = Math.max(far(line[m], A), far(line[n], B)); if (m === n || off >= miss) continue;
      miss = off; best = line.slice(Math.min(m, n), Math.max(m, n) + 1).map(p => [p[0], p[1]] as Point); if (m > n) best.reverse();
    }
    if (!best) continue;
    ways.set(a + '|' + b, best); ways.set(b + '|' + a, [...best].reverse());
    if (!stops.has(a)) stops.set(a, best[0]); if (!stops.has(b)) stops.set(b, best[best.length - 1]);
  }
}

/** The same line in steps of one length, close to gap. */
export function even(line: Point[], gap: number): Point[] {
  const L = line.slice(1).reduce((s, p, i) => s + far(p, line[i]), 0), n = Math.max(1, Math.round(L / gap)), out = [line[0]]; let i = 1, gone = 0;
  for (let k = 1; k < n; k++) {
    const at = L * k / n; while (i < line.length - 1 && gone + far(line[i], line[i - 1]) < at) gone += far(line[i], line[i++ - 1]);
    const a = line[i - 1], b = line[i], t = Math.min(1, (at - gone) / (far(a, b) || 1)); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return [...out, line[line.length - 1]];
}

/** Round a town from one point to another: the shorter way that stays dry, or straight through where there is none. */
export function round([x, z]: Point, from: Point, to: Point, dry: (x: number, z: number) => boolean): Point[] {
  const a = Math.atan2(from[1] - z, from[0] - x), r = far(from, [x, z]), R = far(to, [x, z]), T = 2 * Math.PI, turn = ((Math.atan2(to[1] - z, to[0] - x) - a) % T + T) % T;
  for (const w of turn > Math.PI ? [turn - T, turn] : [turn, turn - T]) {
    const n = Math.max(1, Math.ceil(Math.abs(w) / .2)), arc = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, d = r + (R - r) * t; return [x + Math.cos(a + w * t) * d, z + Math.sin(a + w * t) * d] as Point; });
    if (arc.slice(1, -1).every(p => dry(...p))) return arc;
  }
  return [from, to];
}
