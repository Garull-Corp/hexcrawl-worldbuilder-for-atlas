// A world somebody else puts together: the maps in their squares, and land that grows around whatever maps they bring.
import { describe, expect, it } from 'vitest';
import { FLATTOP, POINTY } from '../src/generator/hex';
import type { DrawnMap } from '../src/generator/types';
import { workshop } from '../src/generator/workshop';
import { growSheet, newWorld } from '../src/generator/world';
import { ATLAS } from '../src/maps';
import { freeSeat, inOrder, seatsOf, square } from '../src/obsidian/seats';

const { frame: FRAME, limit: LIMIT } = POINTY, [galadran, strand] = ATLAS, put = (m: DrawnMap, ...at: [number, number]): DrawnMap => ({ ...m, at }), third = put(galadran, 1, -3);
/** The same map with nobody on it, no roads and no rivers. */
const bare = (m: DrawnMap): DrawnMap => ({ ...m, hexes: m.hexes.map(({ town, danger, ...h }) => h), regions: [], roadHexes: [], roads: [], rivers: [], riverEdges: [], icons: [], dunes: [], peaks: [] });

describe('the squares', () => {
  it('are named as on a chessboard, with north at the top', () => { for (const L of [POINTY, FLATTOP]) expect(seatsOf(L).map(s => square(L, s))).toEqual([1, 2, 3, 4].flatMap(y => [...'ABCD'].map(x => x + y))); expect([[-2, -3], [1, -3], [0, 0], [-2, 0]].map(s => square(POINTY, s as [number, number]))).toEqual(['A1', 'D1', 'C4', 'A4']); });
  it.each([POINTY, FLATTOP].map(L => [L.tops, L] as const))('lie on the map as they do on the board, with tops that are %s', (_, L) => {
    const at = seatsOf(L).map(([x, y]) => L.toMap(...L.hexCentre(x * 22 + 11, y * 26 + 13))); at.forEach(([x, y], i) => { if (i % 4) expect(x).toBeGreaterThan(at[i - 1][0] + 1000); if (i > 3) expect(y).toBeGreaterThan(at[i - 4][1] + 1000); });
    expect(freeSeat(L, [])).toEqual(L.first); const [a, b] = L.first; expect(L.num(...L.hexAt(...L.hexCentre(a * 22, b * 26 + (L.flat ? 25 : 0))))).toBe('0000'); // the first map keeps the numbers it was drawn with
  });
  it('are filled far from one another, until there are none left', () => {
    const maps: DrawnMap[] = []; for (let i = 0; i < 16; i++) maps.push(put(galadran, ...freeSeat(POINTY, maps))); expect(maps[0].at).toEqual([0, 0]); expect(maps[1].at).toEqual([-2, -3]);
    expect(new Set(maps.map(m => m.at.join())).size).toBe(16); expect(freeSeat(POINTY, maps)).toBeNull();
  });
  it('give the same world, whichever map was added first', () => { for (const rest of [[third, strand], [strand, third]]) expect(inOrder([put(galadran, 0, 0), ...rest])).toEqual([galadran, third, strand]); });
  it('keep a first map that lies elsewhere, and another one in the middle', () => { expect(inOrder([put(galadran, 1, -1), put(strand, 0, 0)]).map(m => m.at)).toEqual([[1, -1], [0, 0]]); });
});

describe('land around other maps', () => {
  const worlds: [string, DrawnMap[]][] = [['one map', [galadran]], ['a first map in a corner', [put(strand, -2, -3)]], ['a map without anybody on it', [bare(galadran)].map(({ at, ...m }) => m)], ['two maps side by side', inOrder([put(strand, 0, -1), put(galadran, 1, -1)])]];
  it.each(worlds)('is planned everywhere for %s', (_, maps) => {
    const W = newWorld(maps, 77), todo: [number, number][] = []; for (let y = FRAME.y0 - 1; y <= FRAME.y1 + 1; y++) for (let x = FRAME.x0 - 1; x <= FRAME.x1 + 1; x++) if (LIMIT(x, y)) todo.push([x, y]);
    for (const [x, y] of todo) { const p = W.plan(x, y) || growSheet(x, y, W); W.learn(p); expect(p.hexes.length).toBe(572); }
  });
  it('is built for a map without anybody on it, and beside it', async () => {
    const make = workshop([put(bare(galadran), 1, -2)], 77), a = await make(1, -2, () => {}), b = await make(0, -2, () => {}); expect(a.sites).toEqual([]); for (const s of [a, b]) { expect(s.hexes.length).toBe(572); expect(s.H.some(h => h > 0)).toBe(true); }
  }, 60_000);
});
