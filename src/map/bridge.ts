// What a map tells whoever put it on the page, and what they can ask of it. The web page uses none of this; the Obsidian plugin ties the map to an Atlas scene with it, and to the vault. The 3D map and the 2D one without Atlas (viewer.ts) both take it.
import { COLS, HW, OX, OY, ROWS, latticeOf } from '../generator/hex';
import type { Lattice, Size, Tops } from '../generator/hex';
import type { State } from '../party/journey';
import type { Pen } from './pen';
import type { Roster } from '../party/roster';
import type { HexNotes } from '../party/hexnotes';
import type { Encounters } from '../party/encounters';
import type { Due, Back } from '../party/sheets';
import type { Dungeons } from './dungeons';

/** The flat map: all the sheets of the continent from straight above, always the same piece of the world, so that what stands on it stays right when more is explored.
    Its first hex lies flush in the corner, and a hex is WIDE pixels from side to side. */
export const WIDE = 100, SCALE = WIDE / HW;
export interface Flat {
  width: number; height: number;
  /** From the land to the picture's pixels, and back. */
  to(x: number, z: number): [number, number]; from(x: number, y: number): [number, number];
}
function flat(L: Lattice): Flat {
  const { x0, y0, x1, y1 } = L.frame;
  const along = Math.ceil(((x1 - x0 + 1) * COLS + .5) * WIDE), across = Math.ceil((((y1 - y0 + 1) * ROWS - 1) * 75 + 100) * SCALE), west = HW * x0 * COLS + OX - HW / 2;
  const [left, top] = L.flat ? [-(75 * ((y1 + 1) * ROWS - 1) + OY) - 50, west] : [west, 75 * y0 * ROWS + OY - 50]; // turned a quarter, the last row is the first column
  return {
    width: L.flat ? across : along, height: L.flat ? along : across,
    to: (x, z) => { const [a, b] = L.toMap(x, z); return [(a - left) * SCALE, (b - top) * SCALE]; }, from: (x, y) => L.fromMap(x / SCALE + left, y / SCALE + top),
  };
}
const FLAT = new Map<Lattice, Flat>();
/** That of a world, a map or whatever else says how its hexes stand and how large it is. */
export const flatOf = (of?: { tops?: Tops; size?: Size } | null) => { const L = latticeOf(of); let F = FLAT.get(L); if (!F) FLAT.set(L, F = flat(L)); return F; };

export interface LiveMap {
  /** The party followed, or null for the journey of none. */
  party: { id: string; name: string } | null;
  /** The hex the party is in. */
  at(): [number, number];
  /** Sets the party down in a hex, without any time going by. Says why when it cannot be there. */
  go(q: number, r: number): string | null;
  /** The name of the place there: a town, a region, or the open water. */
  where(q: number, r: number): string;
  /** Whether there is water in that hex, frozen or not, that is no molten rock. */
  water(q: number, r: number): boolean;
  /** The journey as it stands. */
  state(): State;
  /** The explored hexes and the markers players see on them, in one string: when it has changed, so has the picture. */
  explored(): string;
  /** The explored land as the flat map, with the markers that players may see; the rest is blank paper. Null when the map closed or the party set out meanwhile. */
  picture(): Promise<HTMLCanvasElement | null>;
  /** Draws the hex grid with this pen from now on, and offers the GM to change it. */
  draw(pen: Pen): void;
}
export interface Bridge {
  /** The land around the party is there, and the map can be asked for things. */
  ready(map: LiveMap): void;
  /** Where the party's flag stands, in the world, on every step of its way and when it comes to rest. */
  placed(x: number, z: number, walking: boolean): void;
  /** The journey was written down: the hour, what is explored or how the map is seen may have changed. */
  wrote?(): void;
  gone(): void;
  /** The GM changed the pen of the hex grid. */
  pen?(change: Partial<Pen>): void;
  /** The map opens near the party instead of seen whole. */
  near?: boolean;
  /** Puts a button for it among the GM's. */
  button?: { text: string; press: () => void };
  /** The parties. All of them stand on the map, and the GM can change them there. */
  roster?: Roster;
  /** The GM's notes on hexes, and their markers. */
  hexNotes?: HexNotes;
  /** The GM's tables of random encounters. */
  encounters?: Encounters;
  /** Atlas's generator for dungeons, offered to the GM beside Watabou's map. */
  dungeons?: Dungeons;
  /** What the party does is written down with its journey, for a travel log. */
  logs?: boolean;
  /** The character sheets, which another plugin keeps: offers the GM to write a party's rests and failed saves there. */
  sheets?: { offer(party: string, due: Due[]): Promise<Back | null> };
}
