// Where the maps of a world lie: the continent is four squares by four, and a map fills one.
import { POINTY } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import type { DrawnMap } from '../generator/types';

export type Seat = [x: number, y: number];
const FRAME = POINTY.frame; // drawn maps always make a large world
const ALL: Seat[] = []; for (let y = FRAME.y0; y <= FRAME.y1; y++) for (let x = FRAME.x0; x <= FRAME.x1; x++) ALL.push([x, y]);
/** How many squares one lies from the west and from the north, on a map with north at the top. */
const lies = (L: Lattice, [x, y]: Seat): Seat => L.flat ? [FRAME.y1 - y, x - FRAME.x0] : [x - FRAME.x0, y - FRAME.y0];
/** Every square of the continent, from the northwest on, row by row. */
export const seatsOf = (L: Lattice): Seat[] => ALL.map(s => ({ s, at: lies(L, s) })).sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0]).map(o => o.s);
export const seat = (m: DrawnMap): Seat => m.at ?? [0, 0], same = (a: Seat, b: Seat) => a[0] === b[0] && a[1] === b[1];
/** A square as on a chessboard, but with 1 in the north: C4. */
export const square = (L: Lattice, s: Seat) => { const [x, y] = lies(L, s); return 'ABCD'[x] + (y + 1); };
/** The free square farthest from every map there is, so that wild land has room to grow between them. The first map goes where the numbers begin, and so keeps those it was drawn with. */
export function freeSeat(L: Lattice, maps: DrawnMap[]): Seat | null {
  if (!maps.length) return L.first; let best: Seat | null = null, most = 0;
  for (const s of seatsOf(L)) { const d = Math.min(...maps.map(m => Math.hypot(seat(m)[0] - s[0], seat(m)[1] - s[1]))); if (d > most) { most = d; best = s; } } return best;
}
/** Always in one order, whichever was added first: the land between them depends on it. The first map lies at 0,0 without saying so. */
export function inOrder([first, ...rest]: DrawnMap[]): DrawnMap[] {
  if (!first) return []; const { at, ...home } = first; return [at && !same(at, [0, 0]) ? { ...home, at } : home, ...rest.map(m => ({ ...m, at: seat(m) })).sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])];
}
