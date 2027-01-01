// The map appears in rings of hexes round the party, though its land is made a sheet at a time. Here: in what order the sheets are made, and how many rings they are enough for. No DOM and no three.js.
import { COLS, FRAME, ROWS, onContinent } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import type { Spot } from '../generator/types';

const spot = (k: string) => k.split(',').map(Number) as Spot, touch = (a: Spot, b: Spot) => Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2;
/** Every sheet there can be: the continent's, and the coasts and sea round it. */
export const SHEETS: string[] = []; for (let y = FRAME.y0 - 1; y <= FRAME.y1 + 1; y++) for (let x = FRAME.x0 - 1; x <= FRAME.x1 + 1; x++) SHEETS.push(x + ',' + y);
export const isCoast = (k: string) => !onContinent(...spot(k));

/** How many hexes it is from here to the nearest hex of each sheet, which is the first ring that needs it. */
export function ringsTo(L: Lattice, at: Spot): (k: string) => number {
  const known = new Map<string, number>();
  return k => { let n = known.get(k); if (n === undefined) { const [x, y] = spot(k); n = Infinity; for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) n = Math.min(n, L.apart([x * COLS + q, y * ROWS + r], at)); known.set(k, n); } return n; };
}

/** The coasts that must be there before this one. Each is matched to those already made, so the saved ones come in the order they were saved in. */
export const coastsBefore = (k: string, saved: string[]) => { const all = saved.filter(isCoast), i = all.indexOf(k); return i < 0 ? isCoast(k) ? all : [] : all.slice(0, i); };

/**
 * The order in which to make the wanted sheets, those first that the next ring needs.
 * A coast is matched to the land beside it, so it waits for the sheets of the continent it touches. Saved land must be made as it was saved, or it would be other land:
 * of a planned world that is only its coasts, for its chart says what every hex of the continent is; of any other, all that is saved.
 */
export function inOrder(wanted: string[], saved: string[], planned: boolean, rings: (k: string) => number): string[] {
  const near = (list: string[]) => list.map((k): [number, string] => [rings(k), k]).sort((a, b) => a[0] - b[0]).map(([, k]) => k), want = new Set(wanted), out = new Set<string>(planned ? [] : saved);
  const put = (k: string) => { if (out.has(k)) return; if (isCoast(k)) near(SHEETS.filter(o => want.has(o) && !isCoast(o) && touch(spot(o), spot(k)))).forEach(o => out.add(o)); out.add(k); };
  for (const k of near(wanted)) { if (planned && !out.has(k)) coastsBefore(k, saved).forEach(put); put(k); } return [...out];
}

/** The last ring that can be shown whole, while these sheets are still to come. -1 if not even the first hex can. */
export const ringsReady = (pending: string[], rings: (k: string) => number) => Math.min(...pending.map(rings)) - 1;
