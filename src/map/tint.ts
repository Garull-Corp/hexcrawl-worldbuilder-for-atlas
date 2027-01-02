// The weather on the flat map, as drawings for Atlas: the hexes that lie under a front, tinted and outlined in the colours they have in 3D.
// Online, Atlas hands players the whole of a drawing that fog covers only in part. So what lies on land the party has not explored is drawn apart, and marked as hidden from them.
import { HW, OX, OY, key, mix } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import { flatOf } from './bridge';
import { harsh, nameOf } from './weather';
import type { Felt, Weathers } from './weather';

interface Point { x: number; y: number }
/** As much of one of Atlas's drawings as is used here. On the floor, below the grid and the tokens, and locked, so that the GM does not drag it along. */
export interface Drawing { type: 'line'; points: Point[]; holes?: Point[][]; color: string; width: number; opacity: number; fill?: 'solid'; layer: 'map'; locked: true; hidden?: true }
export interface Mark { q: number; r: number; color: string }

// Atlas shows the GM what is hidden at half its strength, and grey fog lies over it as well. So it is drawn stronger and brighter, to look much the same in the end.
const LINE = 5, SHOWN = { fill: .2, line: .8 }, VEILED = { fill: .8, line: 1 };
/** The ice on frozen water. It hides the water, for players must see where they can walk. */
export const ICE = '#e3f3f8';
const FIRM = { shown: .78, veiled: .6 };
/** The same hue, much nearer to its purest. */
export const veiled = (color: string) => { const c = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)), low = Math.min(...c), high = Math.max(...c); return '#' + c.map(v => Math.round(mix(v, (v - low) * 255 / (high - low || 1), .7)).toString(16).padStart(2, '0')).join(''); };

/* ---------- outlines ---------- */
// The corners of all hexes lie on a lattice, in the land's own directions half a hex from left to right and a quarter of one from top to bottom. A corner belongs to three hexes, so at most one outline runs through it.
const CORNERS = [[1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1], [0, -2]], BEHIND = [0, 4, 5, 1, 3, 2]; // clockwise from the upper right; and which of its neighbours lies behind the side that begins there
/** A corner on an outline. hex: the one whose side begins there. */
interface Bend { i: number; j: number; hex: string }
const unkey = (k: string) => k.split(',').map(Number) as [number, number];
/** All outlines of these hexes, each closed: clockwise round the outside, the other way round a hole. */
function outlines(L: Lattice, hexes: ReadonlySet<string>): Bend[][] {
  const from = new Map<string, Bend & { to: string }>(), out: Bend[][] = [];
  for (const k of hexes) { const [q, r] = unkey(k), i = 2 * q + L.odd(r), j = 3 * r, beside = L.neighbours(q, r); CORNERS.forEach(([a, b], n) => { if (hexes.has(key(...beside[BEHIND[n]]))) return; const [c, d] = CORNERS[(n + 1) % 6]; from.set(key(i + a, j + b), { i: i + a, j: j + b, hex: k, to: key(i + c, j + d) }); }); }
  for (const [start] of from) { const loop: Bend[] = []; for (let at = start; from.has(at);) { const { to, ...bend } = from.get(at); from.delete(at); loop.push(bend); at = to; } out.push(loop); }
  return out;
}
/** The pieces that hang together. */
function pieces(L: Lattice, hexes: ReadonlySet<string>): Set<string>[] {
  const left = new Set(hexes), out: Set<string>[] = []; for (const first of left) { left.delete(first); const all = new Set([first]); for (const k of all) for (const n of L.neighbours(...unkey(k))) { const o = key(...n); if (left.delete(o)) all.add(o); } out.push(all); } return out;
}
const place = (L: Lattice, { i, j }: Bend): Point => { const [x, y] = flatOf(L).to(OX + HW / 2 * i, OY + 25 * j); return { x, y }; }, neat = ({ x, y }: Point): Point => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
/** The outlines of these hexes on the flat map, those of holes among them. No two of them touch. */
export const ringsOf = (L: Lattice, hexes: ReadonlySet<string>): Point[][] => outlines(L, hexes).map(l => l.map(b => place(L, b)));
const clockwise = (p: Point[]) => p.reduce((sum, a, i) => { const b = p[(i + 1) % p.length]; return sum + a.x * b.y - b.x * a.y; }, 0) > 0;
/** The same outline a little further in, so that a line along it stays on its own hexes: beside other weather, and at the edge of what is explored. */
function inward(L: Lattice, loop: Bend[], by: number): Point[] {
  const p = loop.map(b => place(L, b)), across = p.map((a, i) => { const b = p[(i + 1) % p.length], long = Math.hypot(b.x - a.x, b.y - a.y); return { x: (a.y - b.y) / long, y: (b.x - a.x) / long }; });
  return p.map((c, i) => { const a = across.at(i - 1), b = across[i], k = by / (1 + a.x * b.x + a.y * b.y); return neat({ x: c.x + (a.x + b.x) * k, y: c.y + (a.y + b.y) * k }); });
}

/** The drawings for these hexes. A tint ends where the explored land does, but the line round it goes only where the weather ends. */
export function tints(L: Lattice, marks: Iterable<Mark>, seen: ReadonlySet<string>): Drawing[] {
  const kinds = new Map<string, Set<string>>(), fills: Drawing[] = [], lines: Drawing[] = []; for (const { q, r, color } of marks) { const all = kinds.get(color); if (all) all.add(key(q, r)); else kinds.set(color, new Set([key(q, r)])); }
  for (const [color, hexes] of kinds) {
    const known = (hex: string) => seen.has(hex), ice = color === ICE, look = (on: boolean) => ({ type: 'line' as const, color: on || ice ? color : veiled(color), layer: 'map' as const, locked: true as const, ...on ? {} : { hidden: true as const } });
    for (const on of [true, false]) for (const piece of pieces(L, new Set([...hexes].filter(k => known(k) === on)))) {
      const rings = outlines(L, piece).map(l => l.map(b => neat(place(L, b)))), edge = rings.find(clockwise), holes = rings.filter(r => r !== edge); fills.push({ ...look(on), points: [...edge, edge[0]], ...holes.length && { holes }, width: 0, opacity: ice ? on ? FIRM.shown : FIRM.veiled : (on ? SHOWN : VEILED).fill, fill: 'solid' });
    }
    if (ice) continue; // the freeze has a line of its own
    for (const loop of outlines(L, hexes)) {
      const p = inward(L, loop, LINE / 2), n = loop.length, draw = (points: Point[], on: boolean) => lines.push({ ...look(on), points, width: LINE, opacity: (on ? SHOWN : VEILED).line }), first = loop.findIndex((b, i) => known(b.hex) !== known(loop.at(i - 1).hex));
      if (first < 0) { draw([...p, p[0]], known(loop[0].hex)); continue; }
      for (let i = 0; i < n;) { const on = known(loop[(first + i) % n].hex), run = [p[(first + i) % n]]; do { i++; run.push(p[(first + i) % n]); } while (i < n && known(loop[(first + i) % n].hex) === on); draw(run, on); }
    }
  }
  return [...fills, ...lines];
}

/* ---------- Atlas's own weather ---------- */
/** What Atlas lets move over a whole scene. direction: where the wind blows to, in degrees clockwise from up the map. speed, density: 0 to 1. */
export interface SceneWeather { kind: 'rain' | 'snow' | 'sand' | 'mist' | 'embers'; direction: number; speed: number; density: number }
const KINDS: Partial<Record<Weathers, SceneWeather['kind']>> = { Storm: 'rain', Rain: 'rain', Blizzard: 'snow', Snow: 'snow', Sandstorm: 'sand', 'Blowing dust': 'sand', Fog: 'mist', Firestorm: 'embers', 'Deep freeze': 'snow' };
const GALE = 95; // the fastest front, in world units an hour
/** The one that looks most like what the party stands in. In coarse steps, or every hour would change it. */
export function sceneWeather(L: Lattice, felt: Felt | null): SceneWeather | null {
  const f = felt?.front, kind = f && KINDS[nameOf(f)]; if (!kind) return null; const tenth = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 10) / 10, wild = harsh(f), [x, y] = L.toMap(f.vx, f.vz);
  return { kind, direction: (Math.round(Math.atan2(x, -y) / (Math.PI / 12)) * 15 + 360) % 360, speed: tenth((wild ? .4 : .1) + .6 * Math.hypot(f.vx, f.vz) / GALE), density: tenth((wild ? .6 : .2) + .4 * felt.amount) };
}
