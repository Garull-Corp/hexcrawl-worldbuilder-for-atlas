// The hex grid, the map sheets laid over it, and the small sums everything else shares.
//
// The hexes of a world stand in one of two ways, and a world keeps the one it was made with. Pointy tops lie in rows, each odd one half a hex further east. Flat tops lie in columns, each odd one
// half a hex further south. The land does not know the difference: it is always made in rows, with x and z as its own two directions. A world of flat tops is the same land turned a quarter, so that
// its rows are seen as columns. Only what comes in from a map or goes out to one is turned (toMap, fromMap), and so are north, the numbers and the light.
// Turned like that it is the even rows that lie further on, and not the odd ones; for that alone every sum over hexes comes from the lattice of its world.
import type { Noise, Spot, Terrain } from './types';

const HW = Math.sqrt(3) * 50, OX = -930.977, OY = -937.5, COLS = 22, ROWS = 26;

/** How the hexes of a world stand. What was made before there was a choice says nothing of it, and is pointy. */
export type Tops = 'pointy' | 'flat';
export interface Topped { tops?: 'flat' }
/** Every sum over hexes, for one way they stand. q, r, x and z are the land's own. */
export interface Lattice {
  tops: Tops; flat: boolean;
  /** 1 for a row that lies half a hex further on, 0 for the others. */
  odd: (r: number) => number;
  hexCentre: (q: number, r: number) => [number, number]; hexAt: (x: number, z: number) => Spot; neighbours: (q: number, r: number) => Spot[];
  /** How many hexes lie from one to the other. */
  apart: (a: Spot, b: Spot) => number;
  /** Every hex belongs to one cluster of 61, a middle hex and the four rings about it; such clusters fill the plane. Gives the middle hex. */
  clusterOf: (q: number, r: number) => Spot;
  /** The number printed on a hex, such as 1503 or -04-12: its column and its row on the map. */
  num: (q: number, r: number) => string;
  /** The hex a number names. A note without quotes gives a plain number, which has lost its first zeros: 312 is 0312, -412 is -0412. */
  hexOf: (t: unknown) => Spot | null;
  /** From the land to the map with north at the top, and back: a place, or a direction. On the map x runs east and y south. */
  toMap: (x: number, z: number) => [number, number]; fromMap: (x: number, y: number) => [number, number];
  /** The sheet on which the numbers begin at 0000. */
  first: [number, number];
}
function lattice(flat: boolean): Lattice {
  const e = +flat, odd = (r: number) => r + e & 1, shift = (r: number) => (r + e - odd(r)) / 2, X = OX + e * HW / 2, first: [number, number] = flat ? [0, -2] : [0, 0], last = (first[1] + 1) * ROWS - 1;
  const hexCentre = (q: number, r: number): [number, number] => [HW * (q + .5 * odd(r)) + OX, 75 * r + OY];
  const hexAt = (x: number, z: number): Spot => {
    const a = x - X, b = z - OY, q = (a / Math.sqrt(3) - b / 3) / 50, r = b / 75, s = -q - r;
    let i = Math.round(q), j = Math.round(r); const k = Math.round(s);
    const dq = Math.abs(i - q), dr = Math.abs(j - r), ds = Math.abs(k - s);
    if (dq > dr && dq > ds) i = -j - k; else if (dr > ds) j = -i - k;
    return [i + shift(j), j];
  };
  const neighbours = (q: number, r: number): Spot[] => { const o = odd(r); return [[q + 1, r], [q - 1, r], [q + o, r - 1], [q + o - 1, r - 1], [q + o, r + 1], [q + o - 1, r + 1]]; };
  const apart = (a: Spot, b: Spot): number => { const x = (h: number[]) => h[0] - shift(h[1]), dx = x(a) - x(b), dz = a[1] - b[1]; return (Math.abs(dx) + Math.abs(dz) + Math.abs(dx + dz)) / 2; };
  const clusterOf = (q: number, r: number): Spot => { const a = q - shift(r), m = Math.floor((5 * a - 4 * r) / 61), n = Math.floor((4 * a + 9 * r) / 61); for (let i = m; i < m + 2; i++) for (let j = n; j < n + 2; j++) { const y = 5 * j - 4 * i, h: Spot = [9 * i + 4 * j + shift(y), y]; if (apart(h, [q, r]) < 5) return h; } };
  const printed = (q: number, r: number): [number, number] => flat ? [last - r, q] : [q, r], named = (a: number, b: number): Spot => flat ? [b, last - a] : [a, b];
  const hexOf = (t: unknown): Spot | null => {
    const m = /^(-?\d\d)(-?\d{2,3})$/.exec(typeof t === 'number' ? (t < 0 ? '-' : '') + String(Math.abs(t)).padStart(4, '0') : String(t ?? '').trim()), h = m && named(+m[1] + 0, +m[2] + 0); // + 0: there is no hex -0
    return h && LIMIT(...sheetOf(...h)) ? h : null;
  };
  return { tops: flat ? 'flat' : 'pointy', flat, odd, hexCentre, hexAt, neighbours, apart, clusterOf, hexOf, first, num: (q, r) => printed(q, r).map(two).join(''), toMap: (x, z) => flat ? [-z, x] : [x, z], fromMap: (x, y) => flat ? [y, -x] : [x, y] };
}
const key = (q: number, r: number) => q + ',' + r, sheetOf = (q: number, r: number): [number, number] => [Math.floor(q / COLS), Math.floor(r / ROWS)];
const two = (v: number) => (v < 0 ? '-' : '') + String(Math.abs(v)).padStart(2, '0');
const clamp = (v: number, a = 0, b = 1): number => v < a ? a : v > b ? b : v, mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rng = (seed: number) => (): number => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (a: number, b: number, c = 0): number => rng(Math.imul(Math.round(a * 8) + 7919, 374761393) ^ Math.imul(Math.round(b * 8) + 104729, 668265263) ^ Math.imul(c + 1, 1274126177))();
// The continent is four sheets by four. Round it lies one ring of sheets where the land closes: past a ragged coast, all is sea.
const FRAME = { x0: -2, y0: -3, x1: 1, y1: 0 }, onContinent = (sx: number, sy: number) => sx >= FRAME.x0 && sx <= FRAME.x1 && sy >= FRAME.y0 && sy <= FRAME.y1;
const LIMIT = (sx: number, sy: number) => sx >= FRAME.x0 - 1 && sx <= FRAME.x1 + 1 && sy >= FRAME.y0 - 1 && sy <= FRAME.y1 + 1;
// How far a spot lies outside those four by four, in world units; 0 anywhere inside.
const offshore = (x: number, z: number) => Math.hypot(Math.max(OX + FRAME.x0 * COLS * HW - x, x - OX - (FRAME.x1 + 1) * COLS * HW, 0), Math.max(OY + FRAME.y0 * ROWS * 75 - z, z - OY - (FRAME.y1 + 1) * ROWS * 75, 0));
const POINTY = lattice(false), FLATTOP = lattice(true);
/** That of a world, a map or whatever else says how its hexes stand. */
const latticeOf = (of?: { tops?: Tops } | null) => of?.tops === 'flat' ? FLATTOP : POINTY;

function noiseField(seed: number): Noise {
  const R = rng(seed), P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; const a = R() * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
  for (let i = 255; i > 0; i--) { const j = R() * (i + 1) | 0, t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const n = (x: number, y: number) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, a = X & 255, b = Y & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const g = (h: number, dx: number, dy: number) => GX[h] * dx + GY[h] * dy;
    const A = P[a] + b, B = P[a + 1] + b;
    return 1.5 * mix(mix(g(P[A], fx, fy), g(P[B], fx - 1, fy), u), mix(g(P[A + 1], fx, fy - 1), g(P[B + 1], fx - 1, fy - 1), u), v);
  };
  return {
    n,
    fbm: (x, y, o) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * n(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return s; },
    ridge: (x, y, o) => { let s = 0, a = .55, w = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(n(x, y)); v = v * v * w; s += a * v; w = clamp(v * 1.6); x = x * 2.07 + 31; y = y * 2.07 + 13; a *= .5; } return s; },
  };
}
// Light and dark woods are one kind of land to the generator; which trees grow there is a separate mark, h.leaf.
const fold = (t: Terrain): Terrain => t === 'forest-light' ? 'forest-dark' : t;
// A smooth line through the given points, sampled every few units.
const curve = (P: number[][], gap: number): number[][] => { const out: number[][] = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / gap)); for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } } out.push(P[P.length - 1].slice(0, 2)); return out; };

export { offshore, fold, HW, OX, OY, COLS, ROWS, POINTY, FLATTOP, latticeOf, key, sheetOf, rng, hash, clamp, mix, step, noiseField, LIMIT, FRAME, onContinent, curve };
