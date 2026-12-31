// Where the maps of a world lie: the continent is four squares by four, and a map fills one.
import { FRAME } from '../generator/hex';
import type { DrawnMap } from '../generator/types';

export type Seat = [x: number, y: number];
/** Every square of the continent, from the northwest. */
export const SEATS: Seat[] = []; for (let y = FRAME.y0; y <= FRAME.y1; y++) for (let x = FRAME.x0; x <= FRAME.x1; x++) SEATS.push([x, y]);
export const seat = (m: DrawnMap): Seat => m.at ?? [0, 0], same = (a: Seat, b: Seat) => a[0] === b[0] && a[1] === b[1];
/** A square as on a chessboard, but with 1 in the north: C4. */
export const square = ([x, y]: Seat) => 'ABCD'[x - FRAME.x0] + (y - FRAME.y0 + 1);
/** The free square farthest from every map there is, so that wild land has room to grow between them. */
export function freeSeat(maps: DrawnMap[]): Seat | null {
  if (!maps.length) return [0, 0]; let best: Seat | null = null, most = 0;
  for (const s of SEATS) { const d = Math.min(...maps.map(m => Math.hypot(seat(m)[0] - s[0], seat(m)[1] - s[1]))); if (d > most) { most = d; best = s; } } return best;
}
/** Always in one order, whichever was added first: the land between them depends on it. The first map lies at 0,0 without saying so. */
export function inOrder([first, ...rest]: DrawnMap[]): DrawnMap[] {
  if (!first) return []; const { at, ...home } = first; return [at && !same(at, [0, 0]) ? { ...home, at } : home, ...rest.map(m => ({ ...m, at: seat(m) })).sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])];
}
