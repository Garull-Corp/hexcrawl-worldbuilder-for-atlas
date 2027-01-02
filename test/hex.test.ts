// The sums over hexes, for both ways they can stand. What Atlas and Perilous Shores do with theirs is written out here in their own terms, so that the two cannot drift apart.
import { describe, expect, it } from 'vitest';
import { COLS, FLATTOP, HW, POINTY, ROWS, key, latticeOf, sheetOf } from '../src/generator/hex';
import { SCALE, WIDE, flatOf } from '../src/map/bridge';
import type { Spot } from '../src/generator/types';

const FRAME = POINTY.frame;
const some: Spot[] = []; for (let q = -25; q < 25; q += 3) for (let r = -60; r < 30; r++) some.push([q, r]);

describe.each([POINTY, FLATTOP])('hexes with $tops tops', L => {
  const { apart, fromMap, hexAt, hexCentre, hexOf, neighbours, num, toMap } = L;
  it('are found again from anywhere inside them', () => {
    for (const h of some) { const [x, z] = hexCentre(...h); for (let i = 0; i < 12; i++) expect(key(...hexAt(x + 42 * Math.cos(i * Math.PI / 6), z + 42 * Math.sin(i * Math.PI / 6)))).toBe(key(...h)); }
  });
  it('touch six others, each a hex away and each touching back', () => {
    for (const h of some) { const [x, z] = hexCentre(...h), near = neighbours(...h); expect(new Set(near.map(n => key(...n))).size).toBe(6);
      for (const n of near) { const [a, b] = hexCentre(...n); expect(Math.hypot(a - x, b - z)).toBeCloseTo(HW, 6); expect(apart(h, n)).toBe(1); expect(neighbours(...n).map(k => key(...k))).toContain(key(...h)); } }
  });
  it('are as far apart as the fewest steps between them', () => {
    const from: Spot = [3, -7], far = new Map([[key(...from), 0]]); let edge = [from]; for (let n = 1; n < 9; n++) { const on: Spot[] = []; for (const h of edge) for (const k of neighbours(...h)) if (!far.has(key(...k))) { far.set(key(...k), n); on.push(k); } edge = on; }
    for (const [k, n] of far) expect(apart(from, k.split(',').map(Number) as Spot)).toBe(n);
  });
  it('are known by their numbers', () => {
    for (let q = (FRAME.x0 - 1) * COLS; q < (FRAME.x1 + 2) * COLS; q++) for (let r = (FRAME.y0 - 1) * ROWS; r < (FRAME.y1 + 2) * ROWS; r++) expect(hexOf(num(q, r))).toEqual([q, r]); // the coasts about the continent too
    expect(hexOf('nowhere')).toBeNull(); expect(hexOf('9999')).toBeNull(); expect(num(...hexOf(312))).toBe('0312'); expect(num(...hexOf(-412))).toBe('-0412');
  });
  it('are turned back as they were turned', () => { expect(fromMap(...toMap(12, -5))).toEqual([12, -5]); expect(toMap(...fromMap(12, -5))).toEqual([12, -5]); });
  it('begin their numbers at a corner of a sheet', () => { expect(sheetOf(...hexOf('0000'))).toEqual(L.first); });
});

it('stand with pointy tops unless it is said that they are flat', () => { expect(latticeOf()).toBe(POINTY); expect(latticeOf({})).toBe(POINTY); expect(latticeOf({ tops: 'flat' })).toBe(FLATTOP); });

// The sheet with the first numbers, as the map shows it. In Perilous Shores the middle of the map is 0,0 and the first hex is 0000; "odd-r" and "odd-q" are its own words.
it('lie in rows where their tops are pointy, each odd one half a hex further east', () => {
  const at = (a: number, b: number) => POINTY.toMap(...POINTY.hexCentre(...POINTY.hexOf(String(a).padStart(2, '0') + String(b).padStart(2, '0'))));
  for (let a = 0; a < COLS; a++) for (let b = 0; b < ROWS; b++) { const [x, y] = at(a, b); expect(x).toBeCloseTo(HW * (a + .5 * (b & 1)) - 930.977, 6); expect(y).toBeCloseTo(75 * b - 937.5, 6); }
});
it('lie in columns where their tops are flat, each odd one half a hex further south', () => {
  const at = (a: number, b: number) => FLATTOP.toMap(...FLATTOP.hexCentre(...FLATTOP.hexOf(String(a).padStart(2, '0') + String(b).padStart(2, '0'))));
  for (let a = 0; a < ROWS; a++) for (let b = 0; b < COLS; b++) { const [x, y] = at(a, b); expect(x).toBeCloseTo(75 * (a - FLATTOP.first[1] * ROWS) - 937.5, 6); expect(y).toBeCloseTo(HW * (b + .5 * (a & 1)) - 930.977, 6); }
});
describe.each([POINTY, FLATTOP])('the picture of hexes with $tops tops', L => {
  const F = flatOf(L), all = [...Array(4 * COLS * 4 * ROWS).keys()].map(i => [FRAME.x0 * COLS + i % (4 * COLS), FRAME.y0 * ROWS + Math.floor(i / (4 * COLS))]), at = all.map(([q, r]) => F.to(...L.hexCentre(q, r))), long = 50 * SCALE, [w, h] = L.flat ? [long, WIDE / 2] : [WIDE / 2, long];
  it('has its first hex flush in the corner, as the grid of Atlas has, and holds every other', () => {
    for (const i of [0, 1]) { const v = at.map(p => p[i]), edge = [w, h][i]; expect(Math.min(...v)).toBeCloseTo(edge, 6); expect([F.width, F.height][i] - Math.max(...v) - edge).toBeGreaterThanOrEqual(-1); expect([F.width, F.height][i] - Math.max(...v) - edge).toBeLessThan(2); }
  });
  it('has each hex where Atlas draws one', () => { // its grid: cells of this width, and every other column, or row, half a cell on
    for (const [x, y] of at) { const [a, b] = L.flat ? [x, y] : [y, x], n = Math.round((a - long) / (1.5 * long)), m = (b - WIDE / 2 - (n & 1) * WIDE / 2) / WIDE; expect(a).toBeCloseTo(long + 1.5 * long * n, 6); expect(Math.abs(m - Math.round(m))).toBeLessThan(1e-6); }
  });
  it('is turned back to the same place', () => { for (const [x, z] of [[0, 0], [123, -456]]) F.from(...F.to(x, z)).forEach((v, i) => expect(v).toBeCloseTo([x, z][i], 6)); });
});
