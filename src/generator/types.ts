// What the generator hands round, and what the page gets from it.

import type { Lattice, Sized, Topped } from './hex';

/** A hex by column and row, as the land counts them: see hex.ts. */
export type Spot = [q: number, r: number];
export type Terrain = 'water' | 'mountain' | 'forest-dark' | 'forest-light' | 'forest-dead' | 'desert' | 'plains' | 'swamp';
export interface Place { name: string; link?: string }
export interface Town extends Place { type: 'city' | 'town' | 'village'; walled?: boolean; info: string }
export interface Hex { q: number; r: number; t: Terrain; land?: string; leaf?: number | boolean; molten?: boolean | number; rocks?: boolean | number; town?: Town; danger?: Place }
export interface Region { name: string; hexes: Spot[]; more?: boolean }
export interface Site { q: number; r: number; x: number; y: number; z: number; rad: number; kind: 'city' | 'town' | 'village' | 'danger'; walled: boolean; info: Partial<Town>; name: string }

/** A map drawn in Watabou's Perilous Shores, as tools/extract.py writes it. at: its place, in whole maps from the first. */
export interface DrawnMap extends Topped {
  name: string; origin: string; seed: number; at?: [number, number]; hexes: Hex[]; regions: { name: string; hexes: string[] }[]; roadHexes: string[][]; riverEdges: string[];
  coast: number[][]; forest: number[][]; leafy?: number[][]; rivers: number[][]; roads: number[][]; peaks: number[][]; dunes: number[]; icons: number[][];
}
/** One sheet of a world that was generated whole, planned already. See chart.ts. */
export interface PlannedMap extends Topped, Sized { name: string; seed: number; at: [number, number]; plan: Plan }
export type MapSheet = DrawnMap | PlannedMap;
/** p: its four corners. door: where the drawing marks one. lit: whether a light burns in it after dark. */
export interface VillageHouse { p: number[]; roof: string; lit?: boolean | number; door?: number[] }
/** A village drawn in Watabou's Village Generator, as tools/village.py writes it. link: where it was drawn. */
export interface Village { name: string; link?: string; pop: number | null; half: number; houses: VillageHouse[]; wells: number[][]; squares: number[][]; roads: { w: number; p: number[] }[]; fields: { p: number[]; rows: number[][] }[]; trees: number[]; lamps: number[][]; water: number[][]; planks: { w: number; p: number[] }[] }

/** A town or city drawn in Watabou's City Generator, as tools/city.py writes it. Outlines and lines are x, z, x, z and so on, in metres.
 *  houses: what it is (0 a house, 1 a church, 2 the castle), its district or -1, then its outline. ring: what the wall goes round, where walls are the
 *  stretches that stand. towers: x, z, radius. gates: two square towers each. */
export interface City {
  name: string; link?: string; half: number; houses: number[][]; ring: number[]; walls: number[][]; towers: number[][]; gates: number[][][]; roads: { w: number; p: number[] }[]; rivers: { w: number; p: number[] }[]; planks: { w: number; p: number[] }[];
  water: number[][]; squares: number[][]; greens: number[][]; wells: number[][]; trees: number[]; fields: number[][]; districts: { name: string; p: number[] }[];
}

/** One kind of country in the wild lands. See REALMS in world.ts. */
export interface Realm { title: string; at: number; rare?: number; s: Record<string, number>; leaf: number; light: number; snow?: number; high?: number; tall?: number; folk?: number; palm?: number; vivid?: number; mesa?: number; crater?: number; vein?: string; shard?: string; words: string }

/** One line of a canyon: x, z and how much of a full canyon it is there, 0 to 1. */
export interface Canyon { pts: number[][] }

/** The plan of a sheet: 22 by 26 hexes and what lies on them, before there is any ground. */
export interface Plan {
  sx: number; sy: number; base?: boolean; climate?: Record<string, number>; hexes: Hex[]; regions: Region[]; rivers: Stream[]; riverHexes: string[]; roadPaths: Spot[][];
  peaks: number[][]; dunes: number[]; canyons?: Canyon[]; canyonHexes?: string[]; icons: number[][]; coast?: number[][]; forest?: number[][]; leafy?: number[][]; roadDots?: number[][][];
}
/** A river, or as much of it as lies on one sheet: x, z and width. start, end: how high its water stands there, where another sheet carries it on. join: it runs into an earlier one. clip: it stops at the sea. lake: it comes out of one. */
export interface Stream { pts: number[][]; start?: number; end?: number; join?: boolean; clip?: boolean; lake?: boolean }
/** Where a road runs off the known land. used: another one carries it on. */
export type RoadEnd = Spot & { used?: boolean };
/** Everything known so far, filled in sheet by sheet. */
export interface World {
  /** How its hexes stand. */
  hex: Lattice; seed: number; tide: number; wild: number; kinds: boolean; countryAt: (x: number, z: number) => [string, number][]; hexes: Map<string, Hex>; sheets: OldSheet[]; names: Set<string>; regionOf: Map<string, string>;
  roadPairs: Set<string>; roadHexes: Set<string>; roadEnds: RoadEnd[]; gulfs: number[][]; noise?: Noise; fields?: Noise; learn(s: Plan): void; mark(): () => void; plan(sx: number, sy: number): Plan | undefined; climate(q: number, r: number): Record<string, number>;
  /** Round a generated world: whether the nearest of its hexes are sea. */
  shore?(q: number, r: number): boolean;
}
export interface Noise { n(x: number, y: number): number; fbm(x: number, y: number, octaves: number): number; ridge(x: number, y: number, octaves: number): number }

/** A sheet's numbers, of whatever kind. */
export type Numbers = (Float32Array | Uint8Array | Uint8ClampedArray) & { rim?: false };
/** The outer band of a sheet's numbers. */
export interface Rim { rim: true; side: Numbers; top: Numbers; foot: Numbers }
/** What is kept of a finished sheet for later ones to match themselves to; the numbers go once it is surrounded. */
export interface OldSheet { sx: number; sy: number; ox: number; oz: number; sites: Site[]; roads: number[][][]; outflow: number[][]; peaks: number[][]; dunes: number[]; hexes: Hex[]; low: Int16Array | null; H: Rim | null; sdf: Rim | null; col: Rim | null; heightAt(x: number, z: number): number }

/** A sheet with its ground made. H: heights, sdf: distance to the shore, both N by N; nrm and col: four bytes a cell. */
export interface Ground {
  base: boolean; sx: number; sy: number; ox: number; oz: number; N: number; HALF: number; CELL: number; H: Float32Array; nrm: Uint8Array<ArrayBuffer>; col: Uint8ClampedArray<ArrayBuffer>; sdf: Float32Array; mount: Float32Array; riverD: Float32Array; gorge: Float32Array; roadD: Float32Array; wood: Uint8Array;
  sites: Site[]; rivers: number[][][]; roads: number[][][]; outflow: number[][]; hexes: Hex[]; regions: Region[]; roadPaths: Spot[][]; riverHexes: string[]; canyonHexes: string[]; peaks: number[][]; dunes: number[]; noise: Noise;
  heightAt(x: number, z: number): number; sdAt(x: number, z: number): number; sandAt(x: number, z: number): number; deadAt(x: number, z: number): number; bogAt(x: number, z: number): number; poolAt(x: number, z: number, b: number): number;
}
/** What stands on the land, by kind of thing: nine numbers each, being place, size, turn, tilt and colour. */
export type Things = Record<string, Float32Array>;
export type Rect = [x0: number, y0: number, x1: number, y1: number];

/** A finished sheet as the page gets it. sharp: the larger pictures. clusters: what stands on it, by cluster of 61 hexes. */
export interface Packed { H: Int16Array; shore: Int8Array; low: { col: Uint8Array; nrm: Uint8Array; sdf: Uint16Array }; sharp: [Blob, Blob]; clusters: { x: number; z: number; kinds: Things }[]; own: ArrayBuffer[] }
export interface PackedSheet extends Packed, Pick<Ground, 'sx' | 'sy' | 'ox' | 'oz' | 'sites' | 'rivers' | 'hexes' | 'regions' | 'roads' | 'roadPaths' | 'riverHexes' | 'canyonHexes'> {}

/** One round of the first sheet, handed over while the rest is still being made. */
export interface Round { hexes: Hex[]; sites: Site[]; kinds: Things; first?: Pick<Ground, 'sdf' | 'rivers' | 'regions' | 'roads' | 'roadPaths' | 'riverHexes' | 'canyonHexes'> & { total: number }; rect?: Rect; H?: Float32Array; nrm?: Uint8Array; col?: Uint8ClampedArray }
export type Tell = (text: string, share: number) => unknown;
export type Part = (round: Round, own: ArrayBuffer[]) => unknown;
/** Builds the sheet at (sx, sy). With at, hands it over in rounds from that hex outward and leaves the plan's fields out of the result. */
export type Make = (sx: number, sy: number, tell: Tell, at?: Spot, part?: Part) => Promise<PackedSheet>;
