// A world of shards: the whole continent is made at once, but only some of its realms are open, and the GM adds the others one by one. What is not open is on no map.
// Every hex belongs to one realm, the sea to the nearest, so the shards fit together without gaps and nothing that is open changes when another is added. No DOM.
import type { Chart } from './chart';
import { COLS, ROWS, clamp, latticeOf } from './hex';
import type { Lattice } from './hex';
import type { Spot } from './types';

/** The ways a shard can be added, clockwise. */
export const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;
/** Why nobody can go to land that is not open. */
export const SHUT = 'The map ends before that. Add a shard to go on.';
export type Way = typeof WAYS[number];
/** A first shard has at least so many hexes of land, and so many dungeons. */
export const LEAST = 200, DARK = 2;

/** What of a chart says which hexes there are. */
type Opened = Pick<Chart, 'realms' | 'open' | 'tops' | 'size'>;

/** Which realm each hex belongs to, one letter for each. state: the realm Azgaar has there, 0 for none. What has none, and all the sea, goes to the nearest. */
export function realmsOf(state: ArrayLike<number>, dry: (i: number) => boolean, next: number[][]): string {
  const of = next.map((_, i) => dry(i) ? state[i] : 0); let edge = of.flatMap((s, i) => s ? [i] : []); if (!edge.length) return 'a'.repeat(of.length);
  while (edge.length) { const on: number[] = []; for (const i of edge) for (const n of next[i]) if (!of[n]) { of[n] = of[i]; on.push(n); } edge = on; }
  return of.map(s => String.fromCharCode(96 + s)).join('');
}
/** How many pairs of hexes lie on either side of the border with each realm beyond these, the longest border first. */
function borders(realms: string, own: string, next: number[][], count: (i: number, n: number) => boolean): [string, number][] {
  const long = new Map<string, number>(); next.forEach((near, i) => { if (own.includes(realms[i])) for (const n of near) if (!own.includes(realms[n]) && count(i, n)) long.set(realms[n], (long.get(realms[n]) ?? 0) + 1); });
  return [...long].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}
/** The realms a world begins with: the one of its home, and as many of its neighbours as it takes to have enough land, a city and dungeons. */
export function firstShard(realms: string, home: number, dry: (i: number) => boolean, next: number[][], cities: number[], dungeons: number[]): string {
  let open = realms[home]; const among = (all: number[]) => all.filter(i => open.includes(realms[i])).length, land = next.flatMap((_, i) => dry(i) ? [i] : []);
  while (among(land) < LEAST || !among(cities) || among(dungeons) < DARK) { const more = borders(realms, open, next, (i, n) => dry(i) && dry(n))[0] ?? borders(realms, open, next, () => true)[0]; if (!more) break; open += more[0]; }
  return open;
}

const reach = ({ frame: { x0, y0, x1, y1 } }: Lattice) => ({ Q0: x0 * COLS, R0: y0 * ROWS, WIDE: (x1 - x0 + 1) * COLS, HIGH: (y1 - y0 + 1) * ROWS });
/** Whose a hex is. What lies outside the continent goes with the nearest of its hexes. */
const realmAt = (C: Opened) => { const { Q0, R0, WIDE, HIGH } = reach(latticeOf(C)); return ([q, r]: Spot) => C.realms[clamp(r - R0, 0, HIGH - 1) * WIDE + clamp(q - Q0, 0, WIDE - 1)]; };
/** Tells of any hex whether it is on the map. All of them are in a world that was not made as shards. */
export const openIn = (C?: Opened): (q: number, r: number) => boolean => { if (!C?.open) return () => true; const of = realmAt(C), { open } = C; return (q, r) => open.includes(of([q, r])); };

/** Which realm would be opened in each direction, seen from a party that stands there. Those that border on its own realm by land come first. Where there are none left, all of the open land counts, and its borders at sea too: so every realm is reached in the end. */
export function doors(C: Chart, at: Spot): Map<Way, string> {
  const out = new Map<Way, string>(); if (!C.open) return out; const L = latticeOf(C), { Q0, R0, WIDE, HIGH } = reach(L), { realms, open } = C;
  const dry = (i: number) => C.ground[i] !== 'w', spot = (i: number): Spot => [Q0 + i % WIDE, R0 + (i / WIDE | 0)], place = (i: number) => L.toMap(...L.hexCentre(...spot(i)));
  const near = (i: number) => L.neighbours(...spot(i)).filter(([q, r]) => q >= Q0 && q < Q0 + WIDE && r >= R0 && r < R0 + HIGH).map(([q, r]) => (r - R0) * WIDE + q - Q0);
  const look = (own: string, count: (i: number, n: number) => boolean) => {
    const sums = new Map<string, number[]>(), mid = [0, 0, 0]; // x, y and how many
    for (let i = 0; i < realms.length; i++) { if (!own.includes(realms[i])) continue; const [x, y] = place(i); if (dry(i)) { mid[0] += x; mid[1] += y; mid[2]++; } for (const n of near(i)) if (!open.includes(realms[n]) && count(i, n)) { const s = sums.get(realms[n]) ?? [0, 0, 0]; s[0] += x; s[1] += y; s[2]++; sums.set(realms[n], s); } }
    for (const [realm, [x, y, n]] of [...sums].sort((a, b) => b[1][2] - a[1][2] || (a[0] < b[0] ? -1 : 1))) { const a = Math.atan2(x / n - mid[0] / (mid[2] || 1), mid[1] / (mid[2] || 1) - y / n), way = WAYS[(Math.round(a / Math.PI * 4) + 8) % 8]; if (!out.has(way)) out.set(way, realm); }
  };
  const here = realmAt(C)(at); if (open.includes(here)) look(here, (i, n) => dry(i) && dry(n)); if (!out.size) look(open, () => true); return out;
}
/** The same world with the shard that lies that way, or null if there is none. */
export const openShard = (C: Chart, at: Spot, way: Way): Chart | null => { const realm = doors(C, at).get(way); return realm ? { ...C, open: C.open + realm } : null; };

/** What the GM's button needs of the world it is for. */
export interface Shards { ways(at: Spot): Way[]; add(at: Spot, way: Way): void }
/** Nothing for a world that is whole. changed: takes the world with one more shard. */
export const shardsOf = (C: Chart | undefined, changed: (C: Chart) => void): Shards | undefined => C?.open && [...C.realms].some(r => !C.open.includes(r)) ? { ways: at => { const d = doors(C, at); return WAYS.filter(w => d.has(w)); }, add: (at, way) => { const more = openShard(C, at, way); if (more) changed(more); } } : undefined;
