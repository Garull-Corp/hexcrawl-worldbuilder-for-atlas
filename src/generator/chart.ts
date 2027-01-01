// Turns a world from Azgaar's Fantasy Map Generator into hexes, all the sheets of the continent at once.
// chartOf(world) decides what every hex is and gives a chart, small enough to save; sheetsOf(chart) gives the sheets the generator builds the land from.
// Its coasts, heights, climate, rivers, peoples, towns and roads are Azgaar's. How they are drawn, and what lies between, is as on every other map here:
// rivers follow hex edges, woods have clearings, and mountains stand where the land is highest. No DOM; the same world gives the same chart.
import { COLS, HW, OX, OY, ROWS, clamp, curve, hash, key, latticeOf, mix, noiseField, rng, shareOf, sheetOf } from './hex';
import type { Lattice, Size, Sized, Topped, Tops } from './hex';
import { ADJ, DUNGEON, LIVING, OF, REALMS, REGION, WORD, drawnAt, dungeonAt, relief, seaward } from './world';
import { layCanyons } from './canyons';
import { firstShard, openIn, realmsOf } from './shards';
import type { Hex, Place, PlannedMap, Spot, Stream, Terrain, Town } from './types';

/** What the hexcrawl reads of a world of Azgaar's, as tools/azgaar/entry.ts hands it over. h: 20 and up is land. */
export interface AzgaarWorld {
  seed: string; width: number; height: number; template: string; name: string; biomes: string[];
  cells: { p: [number, number][]; h: number[]; biome: number[]; temp: number[]; pop: number[]; state: number[]; f: number[] };
  features: ({ type: string; land: boolean; name: string; cells: number } | 0)[];
  burgs: { i: number; cell: number; x: number; y: number; name: string; state: number; capital: boolean; port: boolean; population: number; group: string; walls: boolean; citadel: boolean; plaza: boolean; temple: boolean; shanty: boolean }[];
  states: { i: number; name: string; full?: string }[];
  rivers: { i: number; parent: number; name: string; discharge: number; points: number[][]; cells: number[] }[];
  routes: { group: string; points: number[][] }[];
  markers: { type: string; x: number; y: number; name: string; note: string }[];
}

/** A river from spring to mouth: the corners it bends at, its width at both ends, how high its mouth lies, and the hexes beside it. */
interface Course { p: number[][]; from: number; to: number; base: number; join?: boolean; lake?: boolean; hexes: number[] }
/** A generated world as it is saved. Hexes are counted row by row, from the north-west, or with flat tops column by column, from the north-east; ground and country hold one letter for each. */
export interface Chart extends Topped, Sized {
  v: 1; name: string; seed: number; home: number; ground: string; country: string; countries: string[];
  towns: [number, Town][]; dangers: [number, Place][]; regions: [string, number[]][]; rivers: Course[]; roads: number[][];
  /** Only in a world of shards: which realm each hex belongs to, one letter for each, and the letters of those that are open, in the order they were opened. */
  realms?: string; open?: string;
}

/** How many of the land's own units one point of Azgaar's map is. */
export const SCALE = 7.5;
/** A continent hex by hex: how they are counted, and where on Azgaar's map they lie. */
function layout(L: Lattice) {
  const { frame } = L, Q0 = frame.x0 * COLS, R0 = frame.y0 * ROWS, WIDE = (frame.x1 - frame.x0 + 1) * COLS, HIGH = (frame.y1 - frame.y0 + 1) * ROWS, MAP = { width: Math.ceil((WIDE + .5) * HW / SCALE), height: Math.ceil((HIGH * 75 + 25) / SCALE) };
  const spotOf = (i: number): Spot => [Q0 + i % WIDE, R0 + (i / WIDE | 0)], within = (q: number, r: number) => q >= Q0 && q < Q0 + WIDE && r >= R0 && r < R0 + HIGH, indexOf = (q: number, r: number) => within(q, r) ? (r - R0) * WIDE + q - Q0 : -1;
  const X0 = HW * Q0 + OX - HW / 2, Z0 = 75 * R0 + OY - 50, world = (p: number[]): [number, number] => [p[0] * SCALE + X0, p[1] * SCALE + Z0];
  /** The same world for hexes with flat tops: turned as their land is, and stretched by 2 in 100, for the continent is not quite square. back: where on the other a point of this one lies. */
  const turned = (A: AzgaarWorld): AzgaarWorld => {
    const { width: W, height: H } = MAP, turn = <T extends number[]>([x, y, ...rest]: T) => [y * W / H, (W - x) * H / W, ...rest] as T, both = <T extends { x: number; y: number }>(o: T): T => { const [x, y] = turn([o.x, o.y]); return { ...o, x, y }; }, line = <T extends { points: number[][] }>(o: T): T => ({ ...o, points: o.points.map(turn) });
    return { ...A, cells: { ...A.cells, p: A.cells.p.map(turn) }, burgs: A.burgs.map(both), markers: A.markers.map(both), rivers: A.rivers.map(line), routes: A.routes.map(line) };
  };
  const back = (x: number, z: number): [number, number] => world([MAP.width - (z - Z0) / SCALE * MAP.width / MAP.height, (x - X0) / SCALE * MAP.height / MAP.width]);
  const beside = (i: number) => L.neighbours(...spotOf(i)).map(n => indexOf(...n)).filter(n => n >= 0);
  /** How many hexes lie between a hex and the nearest join of two sheets: 0 right beside one. */
  const inland = (i: number) => { const [q, r] = spotOf(i), a = (q - Q0) % COLS, b = (r - R0) % ROWS; return Math.min(a, b, COLS - 1 - a, ROWS - 1 - b); };
  return { Q0, R0, WIDE, HIGH, MAP, X0, Z0, spotOf, indexOf, world, turned, back, beside, inland };
}
const LAID = new Map<Lattice, ReturnType<typeof layout>>(), laidOut = (L: Lattice) => { let o = LAID.get(L); if (!o) LAID.set(L, o = layout(L)); return o; };
/** The size of map to ask Azgaar for: the shape of the continent. */
export const mapOf = (size: Size) => laidOut(latticeOf({ size })).MAP;

const LETTERS: [string, Terrain, 0 | 1][] = [['w', 'water', 0], ['m', 'mountain', 0], ['d', 'desert', 0], ['p', 'plains', 0], ['s', 'swamp', 0], ['x', 'forest-dead', 0], ['f', 'forest-dark', 0], ['F', 'forest-dark', 1], ['l', 'forest-light', 0], ['L', 'forest-light', 1]];

/* What grows in each of Azgaar's biomes. t: the open ground. wood: how much of it is wooded. in: the kinds of country it may lie in; which one it is changes from stretch to stretch. */
const BIOMES: Record<string, { t: Terrain; wood: number; in: string[] }> = {
  'Hot desert': { t: 'desert', wood: 0, in: ['glow', 'home', 'pulp'] }, 'Cold desert': { t: 'desert', wood: .03, in: ['home', 'pulp', 'home'] },
  Savanna: { t: 'plains', wood: .14, in: ['azure', 'haan', 'pulp', 'azure'] }, Grassland: { t: 'plains', wood: .16, in: ['medieval', 'cartoon', 'bright', 'haan'] },
  'Tropical seasonal forest': { t: 'plains', wood: .5, in: ['azure', 'jade', 'haan'] }, 'Tropical rainforest': { t: 'plains', wood: .74, in: ['jade'] },
  'Temperate deciduous forest': { t: 'plains', wood: .42, in: ['october', 'medieval', 'cartoon', 'bright', 'deep'] }, 'Temperate rainforest': { t: 'plains', wood: .56, in: ['deep', 'cloud', 'medieval', 'october', 'cartoon'] },
  Taiga: { t: 'plains', wood: .66, in: ['shiver', 'winter', 'shiver'] }, Tundra: { t: 'plains', wood: .06, in: ['winter', 'stormy', 'winter'] },
  Glacier: { t: 'plains', wood: 0, in: ['silver', 'winter'] }, Wetland: { t: 'swamp', wood: .3, in: ['murky'] },
};
const PLAIN = BIOMES.Grassland, HARSH = new Set(['winter', 'silver', 'lava', 'haze', 'glow']);
/** Places of Azgaar's that are dungeons here. The others of its marks, such as inns and fairs, are none. */
const DARK = /^(dungeons|ruins|necropolises|caves|libraries|disturbed-burials|rifts|hill-monsters)$/, OWN_NAME = /^(Dungeon|Ruined \w+|Ruins?|Cave|Rift)$/;

/** The nearest cell to any point of Azgaar's map. */
export function finder(P: [number, number][]) {
  const S = 24, box = new Map<number, number[]>(); P.forEach(([x, y], i) => { const k = (y / S | 0) * 999 + (x / S | 0); box.has(k) ? box.get(k).push(i) : box.set(k, [i]); });
  return (x: number, y: number) => {
    const a = Math.floor(x / S), b = Math.floor(y / S); let best = -1, d = Infinity;
    for (let n = 0; n < 60 && (best < 0 || (n - 1) * S < Math.sqrt(d)); n++) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i += Math.abs(j) === n || !n ? 1 : 2 * n) for (const c of box.get((b + j) * 999 + a + i) || []) { const e = (P[c][0] - x) ** 2 + (P[c][1] - y) ** 2; if (e < d) { d = e; best = c; } }
    return best;
  };
}
/** The cheapest way from one place to the first that is a goal. steps: what lies next to a place, and what it costs to go there. */
function way<T>(from: T, goal: (v: T) => boolean, steps: (v: T) => Iterable<[T, number]>, most = Infinity): T[] | null {
  const cost = new Map([[from, 0]]), prev = new Map<T, T>(), heap: [number, T][] = [[0, from]];
  while (heap.length) {
    const [c, v] = heap[0], end = heap.pop(); if (heap.length) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++; if (heap[j][0] >= end[0]) break; heap[i] = heap[j]; i = j; } heap[i] = end; }
    if (c > cost.get(v)) continue; if (c > most) return null; if (v !== from && goal(v)) { const path = [v]; while (path[0] !== from) path.unshift(prev.get(path[0])); return path; }
    for (const [w, d] of steps(v)) if (c + d < (cost.get(w) ?? Infinity)) { cost.set(w, c + d); prev.set(w, v); let i = heap.length; const e: [number, T] = [c + d, w]; while (i) { const j = i - 1 >> 1; if (heap[j][0] <= e[0]) break; heap[i] = heap[j]; i = j; } heap[i] = e; }
  }
  return null;
}
/** Points along a line, no further apart than gap. */
const along = (P: number[][], gap: number) => P.flatMap((a, i) => { const b = P[i + 1]; if (!b) return [a]; const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap)); return Array.from({ length: n }, (_, k) => [mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]); });
interface Corner { x: number; z: number; hex: number[]; to: Corner[]; wet: boolean; rim: boolean; gone: boolean }

/** tops: how its hexes are to stand. size: how large it is, which is how large a map Azgaar was asked for. Either way it is the same world: its chance comes from the places on Azgaar's map, and not from the hexes that lie there.
    shard: only part of it is open at first. What that is comes from the world itself, or is said here, so that it is the same in both kinds of hexes. */
export function chartOf(A: AzgaarWorld, tops: Tops = 'pointy', size: Size = 'large', shard: boolean | string = false): Chart {
  const hex = latticeOf({ tops, size }), { apart, hexAt, hexCentre, neighbours } = hex, { WIDE, HIGH, X0, Z0, spotOf, indexOf, world, turned, back, beside, inland } = laidOut(hex), share = shareOf(hex); if (hex.flat) A = turned(A);
  const seed = 1 + Math.floor(hash(...[0, 1].map(i => [...A.seed].reduce((s, c, n) => s + c.charCodeAt(0) * (n + 3 + i * 7), 0)) as [number, number], A.seed.length) * 2147483000), R = rng(seed), pick = <T>(a: T[]): T => a[R() * a.length | 0], F = noiseField(seed ^ 0x2f6e2b1);
  const N = WIDE * HIGH, ALL = Array.from({ length: N }, (_, i) => i), at = ALL.map(i => hexCentre(...spotOf(i))), spot = hex.flat ? at.map(p => back(...p)) : at, next = ALL.map(i => beside(i)), C = A.cells, cellAt = finder(C.p), cell = (x: number, z: number) => cellAt((x - X0) / SCALE, (z - Z0) / SCALE);

  /* what each hex lies on: seven looks at Azgaar's map, of which most must be land */
  const t: Terrain[] = [], high = new Float32Array(N), biome: string[] = [], state = new Uint16Array(N);
  for (const i of ALL) {
    const seven = [0, 1, 2, 3, 4, 5, 6].map(n => cell(at[i][0] + (n ? 29 * Math.cos(n * Math.PI / 3) : 0), at[i][1] + (n ? 29 * Math.sin(n * Math.PI / 3) : 0))), dry = seven.filter(c => C.h[c] >= 20);
    t[i] = dry.length > 3 ? 'plains' : 'water'; high[i] = dry.length ? dry.reduce((s, c) => s + C.h[c], 0) / dry.length : 0; const c = dry.includes(seven[0]) ? seven[0] : dry[0]; biome[i] = c === undefined ? '' : A.biomes[C.biome[c]]; state[i] = c === undefined ? 0 : C.state[c];
  }
  for (const i of ALL) if (next[i].every(n => t[n] !== t[i])) t[i] = t[next[i][0]]; // no lone hexes
  const land = ALL.filter(i => t[i] !== 'water'), ranked = (of: number[], by: (i: number) => number) => { const o = new Float32Array(N), s = of.map(i => [by(i), i]).sort((a, b) => a[0] - b[0]); s.forEach(([, i], n) => { o[i] = n / s.length; }); return o; };
  for (const i of land) if (!BIOMES[biome[i]]) { const n = next[i].find(n => BIOMES[biome[n]]); biome[i] = n === undefined ? 'Grassland' : biome[n]; }

  /* kinds of country: Azgaar's climate says which there may be, and stretches some 14 hexes across say which of them it is */
  const country = Array<string>(N).fill('home'), SIZE = 1250, cells = new Map<string, [number, number, number]>(), stretch = (i: number, j: number) => { const k = i + ',' + j; if (!cells.has(k)) cells.set(k, [(i + .5 + (hash(i, j, 71) - .5) * .8) * SIZE, (j + .5 + (hash(i, j, 72) - .5) * .8) * SIZE, hash(i + seed % 997, j, 73)]); return cells.get(k); };
  for (const i of land) {
    const [x, z] = spot[i], X = x + 560 * F.fbm(x / 700, z / 700, 4), Z = z + 560 * F.fbm(x / 700 + 40, z / 700, 4), I = Math.floor(X / SIZE), J = Math.floor(Z / SIZE); let d = Infinity, luck = 0;
    for (let b = J - 1; b < J + 2; b++) for (let a = I - 1; a < I + 2; a++) { const [u, v, l] = stretch(a, b), e = Math.hypot(u - X, v - Z); if (e < d) { d = e; luck = l; } }
    const may = (BIOMES[biome[i]] || PLAIN).in; country[i] = may[luck * may.length | 0];
  }
  const waste = (type: RegExp, kind: string, reach: number) => { for (const m of A.markers) if (type.test(m.type)) { const o = hexAt(...world([m.x, m.y])); for (const i of land) if (apart(o, spotOf(i)) + 1.6 * F.n(spot[i][0] / 170, spot[i][1] / 170 + 9) < reach) country[i] = kind; } };
  waste(/^(necropolises|disturbed-burials)$/, 'haze', 4.2); waste(/^volcanoes$/, 'lava', 4.4);
  for (let n = 0; n < 2; n++) { const was = country.slice(); for (const i of land) { const near = next[i].filter(k => t[k] !== 'water').map(k => was[k]), same = near.filter(k => k === was[i]).length; if (same < 2) for (const k of near) if (near.filter(v => v === k).length > Math.max(same, 2)) country[i] = k; } }
  { let edge = land.slice(); const done = new Set(edge); while (edge.length) { const on = []; for (const i of edge) for (const k of next[i]) if (!done.has(k)) { done.add(k); country[k] = country[i]; on.push(k); } edge = on; } } // the sea belongs to the nearest shore

  /* mountains where the land is highest, woods where the climate lets them grow */
  const peak = ranked(land, i => high[i] + 5 * F.n(spot[i][0] / 170 + 11, spot[i][1] / 170)), tree = ranked(land, i => 1.7 * F.fbm(spot[i][0] / 560 + 90, spot[i][1] / 560, 2) + .5 * F.n(spot[i][0] / 150, spot[i][1] / 150 + 33)), leaf: number[] = [];
  for (const i of land) {
    const B = BIOMES[biome[i]] || PLAIN, K = REALMS[country[i]], [x, z] = spot[i], burnt = country[i] === 'lava' || country[i] === 'haze';
    if (high[i] >= 70 || peak[i] > .88 && high[i] > 38) { t[i] = 'mountain'; continue; }
    if (tree[i] >= 1 - (burnt ? .5 : B.wood)) { t[i] = burnt ? 'forest-dead' : .5 + .8 * F.n(x / 260 + 300, z / 260) < (K ? K.light : .4) ? 'forest-light' : 'forest-dark'; if (!burnt && .5 + .8 * F.n(x / 430 + 200, z / 430) < (K ? K.leaf : .3)) leaf[i] = 1; continue; }
    t[i] = burnt && B.t !== 'swamp' ? 'plains' : B.t;
  }
  for (let n = 0; n < 2; n++) for (const i of land) { const near = next[i].map(k => t[k]).filter(v => v !== 'water') as Terrain[]; if (near.length && !near.includes(t[i])) { t[i] = near[0]; leaf[i] = leaf[next[i].find(k => t[k] === near[0])]; } }

  /* rivers: the greatest of Azgaar's, each laid along the hex edges nearest to its course */
  const V = new Map<string, Corner>(), corner = (x: number, z: number) => { const k = Math.round((x - OX) / (HW / 2)) + ':' + Math.round((z - OY) / 25); let v = V.get(k); if (!v) V.set(k, v = { x, z, hex: [], to: [], wet: false, rim: false, gone: false }); return v; };
  for (const i of ALL) { const c = [0, 1, 2, 3, 4, 5].map(n => corner(at[i][0] + 50 * Math.cos((n - .5) * Math.PI / 3), at[i][1] + 50 * Math.sin((n - .5) * Math.PI / 3))); c.forEach((v, n) => { const w = c[(n + 1) % 6]; v.hex.push(i); if (!v.to.includes(w)) v.to.push(w); if (!w.to.includes(v)) w.to.push(v); }); }
  for (const v of V.values()) { v.wet = v.hex.some(i => t[i] === 'water'); v.rim = v.hex.length < 3; v.gone = new Set(v.hex.map(i => sheetOf(...spotOf(i)).join())).size > 1; } // gone: on the join of two sheets, which a river had better cross than follow
  const taken = new Map<Corner, { x: number; z: number; up: number }>(), rivers: Course[] = [], watered = new Set<number>(), wetAt = (p: number[]) => { const i = indexOf(...hexAt(p[0], p[1])); return i < 0 || t[i] === 'water'; };
  const lay = (line: number[][], force: number) => { // one stretch of dry land, from its spring or a lake to the water below or a greater river
    const last = line[line.length - 1], off = (x: number, z: number) => { let m = Infinity; for (const p of line) m = Math.min(m, Math.hypot(p[0] - x, p[1] - z)); return m; }, close = (p: number[], ok: (v: Corner) => boolean) => { let b: Corner, d = 120; const [q, r] = hexAt(p[0], p[1]); for (const h of [[q, r] as Spot, ...neighbours(q, r)]) { const i = indexOf(...h); if (i < 0) continue; for (let n = 0; n < 6; n++) { const v = corner(at[i][0] + 50 * Math.cos((n - .5) * Math.PI / 3), at[i][1] + 50 * Math.sin((n - .5) * Math.PI / 3)), e = Math.hypot(v.x - p[0], v.z - p[1]); if (e < d && ok(v)) { d = e; b = v; } } } return b; };
    const from = close(line[0], v => !v.rim && !taken.has(v)); if (!from) return; const cost = new Map<Corner, number>(), far = (v: Corner) => { let c = cost.get(v); if (c === undefined) cost.set(v, c = off(v.x, v.z)); return c; };
    const path = way(from, v => (v.wet || taken.has(v)) && Math.hypot(v.x - last[0], v.z - last[1]) < 150, function* (v) { if (v !== from && (v.wet || taken.has(v))) return; for (const w of v.to) if (!w.rim && far(w) < 170) yield [w, 1 + (far(w) / 42) ** 2 + hash(v.x + w.x, v.z + w.z, 9) * .5 + (v.gone && w.gone ? 5 : 0) + (w.wet || taken.has(w) ? .5 : 0)]; });
    if (!path || path.length < 5) return;
    const j = (v: Corner, c: number) => (hash(v.x, v.z, c) - .5) * 15, end = path[path.length - 1], into = taken.get(end), lake = from.wet, P: number[][] = [];
    path.forEach(v => { const here = v === end && into ? [into.x, into.z] : [v.x + j(v, 1), v.z + j(v, 2)]; if (P.length) { const a = P[P.length - 1], dx = here[0] - a[0], dz = here[1] - a[1], l = Math.hypot(dx, dz) || 1, b = (hash(v.x, v.z, 4) - .5) * 22; P.push([(a[0] + here[0]) / 2 - dz / l * b, (a[1] + here[1]) / 2 + dx / l * b]); } P.push(here); });
    if (end.wet && !into) { const w = at[end.hex.find(i => t[i] === 'water')]; for (const s of [.35, .7]) P.push([mix(end.x, w[0], s), mix(end.z, w[1], s)]); }
    const base = into ? into.up : .5; path.forEach((v, n) => { if (!taken.has(v)) taken.set(v, { x: P[2 * n][0], z: P[2 * n][1], up: base + (path.length - 1 - n) * RISE * 52 }); });
    const hexes = new Set<number>(); path.forEach((v, n) => { if (n) for (const i of v.hex) if (path[n - 1].hex.includes(i)) hexes.add(i); }); hexes.forEach(i => watered.add(i));
    rivers.push({ p: P.map(p => p.map(v => Math.round(v * 10) / 10)), from: lake ? 2.6 : 1.2, to: Math.min(6.5, 1.8 + path.length * .13 + force * 2.4), base, ...(into && { join: true }), ...(lake && { lake }), hexes: [...hexes] });
  };
  const great = A.rivers.filter(r => r.points.length > 1).sort((a, b) => b.discharge - a.discharge), most = Math.round(8 * share + land.length / 90);
  for (const [n, r] of great.entries()) { if (rivers.length >= most) break; const line = along(r.points.map(world), 22); let run = []; for (const p of [...line, null]) if (p && !wetAt(p)) run.push(p); else { if (run.length > 12) lay(p ? [...run, p] : run, 1 - n / great.length); run = []; } }

  /* settlements: Azgaar's, the greatest first, wherever there is room for one more */
  const towns: [number, Town][] = [], dangers: [number, Place][] = [], built: Spot[] = [], names = new Set<string>(), full = new Map(A.states.map(s => [s.i, s.full || s.name])), near = (i: number, k: Terrain) => next[i].filter(n => t[n] === k).length;
  const free = (i: number, gap: number) => t[i] !== 'water' && inland(i) > 0 && !built.some(b => apart(b, spotOf(i)) < gap), room = (x: number, z: number, gap: number) => { const o = hexAt(x, z), i = indexOf(...o); if (i < 0) return -1; const by = [i, ...next[i], ...next[i].flatMap(n => next[n])].filter(n => free(n, gap)); return by.length ? by.reduce((a, b) => apart(spotOf(b), o) < apart(spotOf(a), o) ? b : a) : -1; };
  const seedNo = () => 1 + (R() * 2147483000 | 0), fresh = (make: () => string) => { for (let n = 0; n < 60; n++) { const s = make(); if (!names.has(s)) { names.add(s); return s; } } return make(); }, plainly = (n: number) => Math.max(20, n < 1000 ? Math.round(n / 10) * 10 : n < 10_000 ? Math.round(n / 100) * 100 : Math.round(n / 1000) * 1000).toLocaleString('en-US');
  const rank = A.burgs.slice().sort((a, b) => +b.capital - +a.capital || b.population - a.population), cities = Math.round(13 * share), typeOf = (b: AzgaarWorld['burgs'][number], n: number): Town['type'] => b.capital || n < cities ? 'city' : n < rank.length * .4 ? 'town' : 'village';
  rank.forEach((b, n) => {
    const type = typeOf(b, n), i = room(...world([b.x, b.y]), type === 'city' ? 5 : 3); if (i < 0) return; built.push(spotOf(i)); names.add(b.name); if (t[i] === 'mountain') t[i] = 'plains';
    const [q, r] = spotOf(i), coast = near(i, 'water') > 0, river = watered.has(i), walled = type !== 'village', on = LIVING[t[i] === 'forest-light' ? 'forest-dark' : t[i] as keyof typeof LIVING], kind = coast ? (walled ? 'port' : 'fishing') : river && walled ? 'riverside' : on, realm = full.get(b.state) && b.state ? the(full.get(b.state)) : '';
    towns.push([i, { name: b.name, type, walled, info: `A ${walled ? 'walled ' : ''}${kind} ${type} of about ${plainly(b.population * 1000)} people${!realm ? ', under no ruler' : b.capital ? `, and the capital of ${realm}` : ` in ${realm}`}.`,
      link: drawnAt(type, b.name, { seed: seedNo(), size: type === 'city' ? 40 + (R() * 15 | 0) : 15 + (R() * 16 | 0), river, coast, sea: seaward(hex, q, r, n => t[indexOf(...n)] === 'water'), shanty: b.shanty, citadel: b.citadel, temple: b.temple }) }]);
  });

  /* dungeons: the dark places of Azgaar's, and more of our own until there is one within a few days of everywhere */
  const cave = () => { const k = pick(pick(DUNGEON)); return R() < .5 ? `${pick(ADJ)} ${k}` : `${k} Of ${pick(OF)}`; }, dig = (i: number, name: string) => { built.push(spotOf(i)); dangers.push([i, { name, link: dungeonAt(name, seedNo()) }]); };
  // Azgaar marks about as many places on a small map as on a large one, so on a small one some are left out by chance.
  const dark = A.markers.filter(m => DARK.test(m.type)), enough = land.length / 130; if (size !== 'large') for (let i = dark.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [dark[i], dark[j]] = [dark[j], dark[i]]; }
  for (const m of dark) { if (size !== 'large' && dangers.length >= enough) break; const i = room(...world([m.x, m.y]), 3); if (i >= 0) dig(i, OWN_NAME.test(m.name) || names.has(m.name) ? fresh(cave) : (names.add(m.name), m.name)); }
  const lure = { mountain: 1.4, 'forest-dead': 1.7, swamp: 1.3, desert: .9, 'forest-dark': .8, 'forest-light': .8, plains: 0 };
  for (const [, i] of land.map(i => [lure[t[i] as keyof typeof lure] + R() * 2.2, i]).sort((a, b) => b[0] - a[0])) { if (dangers.length >= enough) break; if (free(i, 4)) dig(i, fresh(cave)); }

  /* roads: every settlement joins the network, by Azgaar's own roads and trails where there are any */
  const FEE: Partial<Record<Terrain, number>> = { plains: 1, desert: 1.1, 'forest-dark': 1.7, 'forest-light': 1.6, 'forest-dead': 1.5, swamp: 2.2, mountain: 4.2 }, trodden = new Set<number>(), pairs = new Set<string>(), onRoad = new Set<number>(), roads: number[][] = [], homes = new Map(towns), over = A.routes.filter(r => /road|trail/.test(r.group));
  for (const r of over) for (const p of along(r.points.map(world), 30)) trodden.add(indexOf(...hexAt(p[0], p[1])));
  const connect = (from: number, goal: (i: number) => boolean, far: number) => {
    const path = way(from, goal, function* (i) { for (const n of next[i]) if (t[n] !== 'water') yield [n, pairs.has(i + '|' + n) ? .3 : FEE[t[n]] * (.8 + .4 * hash(...spotOf(n), 5)) * (trodden.has(n) ? .55 : 1)]; }, far); if (!path) return; let run = [path[0]];
    path.forEach((n, k) => { onRoad.add(n); if (!k) return; const a = path[k - 1]; if (pairs.has(a + '|' + n)) { if (run.length > 1) roads.push(run); run = [n]; } else { run.push(n); pairs.add(a + '|' + n); pairs.add(n + '|' + a); } }); if (run.length > 1) roads.push(run);
  };
  const seat = (p: number[]) => { const o = hexAt(...world(p)); let b = -1, d = 3; for (const [i] of towns) { const e = apart(o, spotOf(i)); if (e < d) { d = e; b = i; } } return b; };
  for (const r of over) if (r.group === 'roads') { const a = seat(r.points[0]), b = seat(r.points[r.points.length - 1]); if (a >= 0 && b >= 0 && a !== b) connect(a, i => i === b, 70); }
  const done = new Set<number>(); for (const [i, h] of towns.slice().sort((a, b) => 'ctv'.indexOf(a[1].type[0]) - 'ctv'.indexOf(b[1].type[0]))) { if (!onRoad.has(i)) connect(i, n => onRoad.has(n) || done.has(n), h.type === 'village' ? 24 : 50); done.add(i); }

  /* named regions: stretches of one kind of ground. Wide ones are shared out among several names. */
  const regions: [string, number[]][] = [], seen = new Set<number>(), like = (i: number) => t[i] === 'forest-light' ? 'forest-dark' : t[i];
  for (const i of land) {
    if (seen.has(i)) continue; const patch = [i]; seen.add(i); for (const p of patch) for (const n of next[p]) if (!seen.has(n) && like(n) === like(i)) { seen.add(n); patch.push(n); }
    if (patch.length < 9) continue; const heart = [patch[patch.length >> 1]], gap = new Map(patch.map(p => [p, apart(spotOf(p), spotOf(heart[0]))]));
    while (heart.length < patch.length / 85) { let b = patch[0]; for (const p of patch) if (gap.get(p) > gap.get(b)) b = p; heart.push(b); for (const p of patch) gap.set(p, Math.min(gap.get(p), apart(spotOf(p), spotOf(b)))); }
    const parts = heart.map((): number[] => []); for (const p of patch) { let b = 0, d = Infinity; heart.forEach((h, n) => { const e = apart(spotOf(p), spotOf(h)) + 1.5 * F.n(spot[p][0] / 200 + n * 9, spot[p][1] / 200); if (e < d) { d = e; b = n; } }); parts[b].push(p); }
    for (const p of parts) if (p.length >= 9) { const K = REALMS[country[p[p.length >> 1]]]; regions.push([fresh(() => pick(REGION[like(i) as keyof typeof REGION]).replace('{a}', pick(K ? K.words.split(',') : WORD.a)).replace('{o}', pick(WORD.odd))), p]); }
  }

  /* the journey begins in a city of a mild country, not far from the middle of the land */
  const realms = shard ? realmsOf(state, i => t[i] !== 'water', next) : '', may = typeof shard === 'string' ? towns.filter(([i]) => shard.includes(realms[i])) : towns;
  const mid = [0, 1].map(k => land.reduce((s, i) => s + at[i][k], 0) / (land.length || 1)), begin = may.map(([i, h]) => [Math.hypot(at[i][0] - mid[0], at[i][1] - mid[1]) + (HARSH.has(country[i]) ? 4000 : 0) + (h.type === 'city' ? 0 : 9000), i]).sort((a, b) => a[0] - b[0])[0], home = begin ? begin[1] : land[0] ?? 0;
  const open = shard === true ? firstShard(realms, home, i => t[i] !== 'water', next, towns.filter(([, h]) => h.type === 'city').map(([i]) => i), dangers.map(([i]) => i)) : shard;
  const countries = [...new Set(country)], letter = (i: number) => LETTERS.find(l => l[1] === t[i] && l[2] === (leaf[i] || 0))?.[0] ?? LETTERS.find(l => l[1] === t[i])[0];
  return { v: 1, ...(hex.flat && { tops: 'flat' }), ...(size !== 'large' && { size }), name: A.name || 'Nameless land', seed, home, ground: ALL.map(letter).join(''), country: country.map(c => String.fromCharCode(97 + countries.indexOf(c))).join(''), countries, towns, dangers, regions, rivers, roads, ...(open && { realms, open }) };
}
/** "the Kingdom of Whitland", but "Braitshore" */
const the = (name: string) => / /.test(name) ? 'the ' + name.replace(/^The /, '') : name;
/** How much a river's water climbs for each unit away from its mouth, where it crosses from sheet to sheet. */
const RISE = .012, TOP = 13;

/** The hex where the journeys on it begin. */
export const homeOf = (C: Chart): Spot => laidOut(latticeOf(C)).spotOf(C.home);
/** The hex at a point of Azgaar's map, in a world with pointy tops. */
export const hexOn = (C: Chart) => { const L = latticeOf(C), { world } = laidOut(L); return (x: number, y: number) => L.hexAt(...world([x, y])); };
/** How much of a chart is land, 0 to 1. */
export const dryness = (C: Pick<Chart, 'ground'>) => 1 - C.ground.split('w').length / C.ground.length;

/** Every hex of a chart, row by row, with what stands on it. */
export function charted(C: Chart): Hex[] {
  const { spotOf } = laidOut(latticeOf(C)), hexes: Hex[] = [...C.ground].map((c, i) => { const [q, r] = spotOf(i), [, t, leaf] = LETTERS.find(l => l[0] === c), land = C.countries[C.country.charCodeAt(i) - 97]; return { q, r, t, ...(land !== 'home' && { land }), ...(leaf && { leaf }) }; });
  for (const [i, town] of C.towns) hexes[i].town = town; for (const [i, danger] of C.dangers) hexes[i].danger = danger; return hexes;
}

/** How much there is to find in what is open of a chart. */
export function chartedOpen(C: Chart): { towns: number; rivers: number; dangers: number } {
  const { spotOf } = laidOut(latticeOf(C)), lies = openIn(C), on = (i: number) => lies(...spotOf(i)); return { towns: C.towns.filter(([i]) => on(i)).length, rivers: C.rivers.filter(r => r.hexes.some(on)).length, dangers: C.dangers.filter(([i]) => on(i)).length };
}

/** The sheets of a chart, the one where the journey begins first. */
export function sheetsOf(C: Chart): PlannedMap[] {
  const hexes = charted(C), hex = latticeOf(C), { hexAt, neighbours } = hex, { Q0, R0, WIDE, HIGH, spotOf, indexOf, inland } = laidOut(hex);
  const mine = (i: number) => sheetOf(...spotOf(i)).join(), groups = new Map<string, Hex[]>(); hexes.forEach((h, i) => { const k = mine(i); groups.has(k) ? groups.get(k).push(h) : groups.set(k, [h]); });
  const streams = new Map<string, Stream[]>(), wet = new Map<string, Set<string>>(), roads = new Map<string, Spot[][]>(), add = <T>(m: Map<string, T[]>, k: string, v: T) => { m.has(k) ? m.get(k).push(v) : m.set(k, [v]); };
  for (const c of C.rivers) { // each sheet has its own piece of a river, and both sides of a join know how high the water stands there
    const line = curve(c.p, 5), sum = [0]; line.forEach((p, i) => { if (i) sum.push(sum[i - 1] + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1])); });
    const all = sum[sum.length - 1], level = (i: number) => Math.min(TOP, c.base + (all - sum[i]) * RISE), pts = line.map((p, i) => [p[0], p[1], mix(c.from, c.to, sum[i] / all)]), of = pts.map(p => { const [q, r] = hexAt(p[0], p[1]); return sheetOf(clamp(q, Q0, Q0 + WIDE - 1), clamp(r, R0, R0 + HIGH - 1)).join(); });
    const runs: [string, number, number][] = []; of.forEach((k, i) => { const o = runs[runs.length - 1]; if (o && o[0] === k) o[2] = i; else runs.push([k, i, i]); });
    for (let i = 0; i < runs.length && runs.length > 1;) if (runs[i][2] - runs[i][1] < 12) { const [a] = runs.splice(i, 1); if (i) runs[i - 1][2] = a[2]; else runs[0][1] = a[1]; if (i && runs[i]?.[0] === runs[i - 1][0]) { runs[i - 1][2] = runs[i][2]; runs.splice(i, 1); } } else i++; // it only brushes past that sheet
    runs.forEach(([k, a, b], n) => { const last = n === runs.length - 1; add(streams, k, { pts: pts.slice(a, last ? b + 1 : b + 2), ...(n && { start: level(a) }), ...(!last && { end: level(b + 1) }), join: last && !!c.join, clip: last, lake: !n && !!c.lake }); });
    for (const i of c.hexes) { const k = mine(i); if (!wet.has(k)) wet.set(k, new Set()); wet.get(k).add(key(...spotOf(i))); }
  }
  for (const road of C.roads) { let run: number[] = []; for (const i of road) { run.push(i); if (run.length > 1 && mine(run[run.length - 2]) !== mine(i)) { add(roads, mine(run[0]), run.map(spotOf)); run = [i]; } } if (run.length > 1) add(roads, mine(run[0]), run.map(spotOf)); }
  const home = mine(C.home), high = (h: Hex) => neighbours(h.q, h.r).filter(n => hexes[indexOf(...n)]?.t === 'mountain').length;
  return [...groups].sort((a, b) => +(b[0] === home) - +(a[0] === home)).map(([k, all]) => {
    const [sx, sy] = k.split(',').map(Number), rivers = streams.get(k) || [], roadPaths = roads.get(k) || [], inside = (q: number, r: number) => { const i = indexOf(q, r); return i >= 0 && mine(i) === k && inland(i) > 0; };
    if (k === home) { const h = all.indexOf(hexes[C.home]); all.unshift(...all.splice(h, 1)); } // whoever looks for a place to begin finds it first
    const regions = C.regions.map(([name, of]) => ({ name, hexes: of.filter(i => mine(i) === k).map(spotOf), more: true })).filter(g => g.hexes.length);
    return { ...(hex.flat && { tops: 'flat' }), ...(C.size && { size: C.size }), name: C.name, seed: C.seed, at: [sx, sy], plan: { sx, sy, hexes: all, regions, rivers, riverHexes: [...wet.get(k) || []], ...layCanyons(hex, all, rivers.map(r => r.pts), roadPaths, inside), roadPaths, ...relief(hex, all, high), icons: [] as number[][] } };
  });
}
