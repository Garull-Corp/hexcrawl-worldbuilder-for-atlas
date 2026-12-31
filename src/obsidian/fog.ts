// Atlas's own fog over the flat map of a generated world: it hides from the players, at the table and online, what the party has not explored. The GM sees through it, and can lift or lay more with Atlas's fog tool.
import { hexCentre } from '../generator/hex';
import { FLAT, SCALE } from '../map/bridge';

/** What Atlas's fog is made of, as far as it is used here. */
export type Fog = { type: 'rectangle'; isErasing: boolean; x: number; y: number; width: number; height: number } | { type: 'lasso'; isErasing: boolean; points: { x: number; y: number }[] };

/** The hexes of each row that lie side by side, as one outline each, a hair wider than they are so that no line stays between them. */
export function strips(hexes: Iterable<string>): { x: number; y: number }[][] {
  const rows = new Map<number, number[]>(); for (const k of hexes) { const [q, r] = k.split(',').map(Number); const row = rows.get(r); if (row) row.push(q); else rows.set(r, [q]); }
  return [...rows].sort((a, b) => a[0] - b[0]).flatMap(([r, qs]) => {
    const runs: [number, number][] = []; for (const q of qs.sort((a, b) => a - b)) { const last = runs.at(-1); if (last && q <= last[1] + 1) last[1] = q; else runs.push([q, q]); }
    return runs.map(([a, b]) => {
      const over = .6, w = 50, half = 25 * SCALE, tip = 50 * SCALE, mid = (q: number) => FLAT.to(...hexCentre(q, r)), points: [number, number][] = [], all = Array.from({ length: b - a + 1 }, (_, i) => mid(a + i)), left = all[0][0] - w - over, right = all.at(-1)[0] + w + over;
      all.forEach(([x, y], i) => points.push([i ? x - w : left, y - half - over], [x, y - tip - over])); const y = all[0][1]; points.push([right, y - half - over], [right, y + half + over]);
      all.reverse().forEach(([x], i) => points.push([x, y + tip + over], [i === all.length - 1 ? left : x - w, y + half + over])); return points.map(([x, y]) => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }));
    });
  });
}
/** What lifts the fog from the hexes that are new among the explored, and lays it back over those that no longer are, as after an undo. */
export function fogFor(was: ReadonlySet<string>, seen: ReadonlySet<string>): Fog[] {
  const cut = (from: ReadonlySet<string>, by: ReadonlySet<string>, isErasing: boolean): Fog[] => strips([...from].filter(k => !by.has(k))).map(points => ({ type: 'lasso', isErasing, points })); return [...cut(was, seen, false), ...cut(seen, was, true)];
}
/** Fog over the whole map, but for the explored hexes. */
export const fogOver = (seen: ReadonlySet<string>): Fog[] => [{ type: 'rectangle', isErasing: false, x: 0, y: 0, width: FLAT.width, height: FLAT.height }, ...fogFor(new Set(), seen)];
