// A party on the road has to walk the road as it is drawn, so every step of every road must be found on the drawing.
import { describe, expect, it } from 'vitest';
import { POINTY, key } from '../src/generator/hex';
import type { Spot } from '../src/generator/types';
import { ATLAS } from '../src/maps';
import { even, layRoads, noRoads, round, type Point } from '../src/map/roads';

const { hexCentre } = POINTY;
const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const read = (M: any) => {
  const paths: Spot[][] = M.roadHexes.map((p: string[]) => p.map(s => s.match(/\d+/g)!.map(Number) as Spot)), lines: number[][][] = M.roads.map((r: number[]) => r.flatMap((_, i) => i % 2 ? [] : [[r[i], r[i + 1]]]));
  const roads = noRoads(); layRoads(POINTY, roads, paths, lines); return { paths, lines, ...roads };
};

describe('roads', () => {
  it.each(ATLAS.map(M => [M.name, M] as const))('finds every step on the map of %s', (_, M) => {
    const { paths, lines, ways, stops } = read(M), dots = new Set(lines.flat().map(p => p.join())), lost: string[] = [];
    for (const p of paths) for (let i = 1; i < p.length; i++) {
      const id = key(...p[i - 1]) + '|' + key(...p[i]), w = ways.get(id); if (!w) { lost.push(id); continue; }
      expect(w.every(q => dots.has(q.join()))).toBe(true);
      expect(far(w[0], hexCentre(...p[i - 1]))).toBeLessThan(45); expect(far(w.at(-1)!, hexCentre(...p[i]))).toBeLessThan(45);
      expect(w.slice(1).reduce((s, q, j) => s + far(q, w[j]), 0)).toBeLessThan(160); // no way round by the rest of the road
      expect(ways.get(key(...p[i]) + '|' + key(...p[i - 1]))).toEqual([...w].reverse()); expect(stops.has(key(...p[i]))).toBe(true);
    }
    expect(lost).toEqual([]);
  });
  it('walks at one speed: every step along a line is as long', () => {
    const l = even([[0, 0], [30, 0], [30, 0], [100, 0]], 9.6), d = l.slice(1).map((p, i) => far(p, l[i]));
    expect(l[0]).toEqual([0, 0]); expect(l.at(-1)).toEqual([100, 0]); for (const v of d) expect(v).toBeCloseTo(10);
  });
  it('goes round a town the short way, the long way if that is dry, and else through it', () => {
    const go = (dry: (x: number, z: number) => boolean) => round([0, 0], [20, 0], [0, 30], dry), mid = (a: Point[]) => a[a.length >> 1];
    expect(mid(go(() => true))[0]).toBeGreaterThan(0); expect(mid(go((x, z) => !(x > 1 && z > 1)))[0]).toBeLessThan(0); expect(go(() => false)).toEqual([[20, 0], [0, 30]]);
    for (const p of go(() => true)) expect(far(p, [0, 0])).toBeGreaterThan(19.9);
  });
});
