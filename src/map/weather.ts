// The weather: fronts of every size and outline that form somewhere, wander or travel over the land and die out again, all by chance. Nothing here knows where the party is.
// Everything follows from the party's seed and its clock. So nobody knows what comes, yet it is the same on every device, it is still
// there after a reload, and taking a move back takes the weather back too. That is why nothing is worked out step by step: where a front is, and how it looks, is a sum over its age. No DOM and no three.js.
import { COLS, HW, OX, OY, POINTY, ROWS, clamp, mix, key, rng, step } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import { RULES, type Rules, type Sky } from './rules';

/** How a country bends the weather, each from 0 to 1. cold: rain falls as snow. dry: dust instead. damp: fog lingers. wild: more storms. fire: volcanic. */
export interface Climate { cold: number; dry: number; damp: number; wild: number; fire: number }
/** What lies about a spot, each from 0 to 1. sea: water. high: mountains. */
export interface Ground { sea: number; high: number }
export type Kind = 'storm' | 'rain' | 'fog' | 'cloud' | 'ash' | 'frost';
/** An outline. cs, sn: which way its longer side lies. long, wide: how far it is stretched along that side and across it. waves: how it swells and narrows two, three and five times on the way round, each as two numbers. */
export interface Shape { cs: number; sn: number; long: number; wide: number; waves: [number, number, number, number, number, number] }
/** One front as it is at some hour. kin: what it shares with the others that are parts of the same weather. r: its radius before shape stretches it, in world units. power: 0 to 1, how far it has grown. vx, vz: units an hour. wanders: its course says nothing of where it will be. seed: 0 to 1, for its looks. */
export interface Front { id: string; kin: string; kind: Kind; x: number; z: number; r: number; shape: Shape; power: number; vx: number; vz: number; wanders: boolean; seed: number; cold: number; dry: number }

export const HEX = HW; // from one hex to the next, 6 miles
const SLOT = 3, CELL = 1100, LONGEST = 192; // every so many hours each square of the world may bring forth a front; none lives longer
const TAU = Math.PI * 2;

/* ---------- outlines ---------- */
export const ROUND: Shape = { cs: 1, sn: 0, long: 1, wide: 1, waves: [0, 0, 0, 0, 0, 0] };
/** How deep a spot lies in a front, whose middle is that far away: 0 in the middle, 1 on the outline, and more beyond it. sky.ts has the same sum for the graphics card, so that the clouds lie where the weather is felt. */
export function deep({ r, shape: { cs, sn, long, wide, waves: w } }: Pick<Front, 'r' | 'shape'>, dx: number, dz: number) {
  const u = (dx * cs + dz * sn) / (r * long), v = (dz * cs - dx * sn) / (r * wide), m = Math.hypot(u, v); if (m < 1e-6) return 0;
  const a = u / m, b = v / m, a2 = a * a - b * b, b2 = 2 * a * b, a3 = a * a2 - b * b2, b3 = a * b2 + b * a2, a5 = a2 * a3 - b2 * b3, b5 = a2 * b3 + b2 * a3;
  return m / (1 + a2 * w[0] + b2 * w[1] + a3 * w[2] + b3 * w[3] + a5 * w[4] + b5 * w[5]);
}
/** The most by which its waves carry an outline outwards. */
export const swell = ({ waves: w }: Shape) => 1 + Math.hypot(w[0], w[1]) + Math.hypot(w[2], w[3]) + Math.hypot(w[4], w[5]);
/** No part of a front lies further from its middle. */
export const span = (f: Pick<Front, 'r' | 'shape'>) => f.r * Math.max(f.shape.long, f.shape.wide) * swell(f.shape);
/** From its middle to its outline, in this direction. */
export const outTo = (f: Pick<Front, 'r' | 'shape'>, angle: number) => 1 / deep(f, Math.cos(angle), Math.sin(angle));

// What each country adds, by its name in REALMS. The drawn maps are temperate.
const LANDS: Record<string, Partial<Climate>> = {
  winter: { cold: 1 }, silver: { cold: 1, wild: .3 }, shiver: { cold: .9 }, cloud: { damp: 1 }, stormy: { wild: 1 }, haze: { damp: .9 }, murky: { damp: .8 }, deep: { damp: .4 },
  jade: { wild: .5, damp: .4 }, azure: { wild: .3 }, pulp: { dry: 1 }, glow: { dry: 1, wild: .2 }, lava: { dry: .8, wild: .4, fire: 1 },
};
/** The climate of a spot, from the shares its countries have in it. */
export const climateOf = (lands: [string, number][]): Climate => lands.reduce((c, [n, w]) => { for (const k in LANDS[n]) c[k as keyof Climate] += LANDS[n][k as keyof Climate] * w; return c; }, { cold: 0, dry: 0, damp: 0, wild: 0, fire: 0 });

/* ---------- firestorms ---------- */
// A volcanic region: its middle, and how far it reaches in each of so many directions. A firestorm is born of one and circles it,
// now over its heart and now along its rim, but never leaves it.
interface Volcano { x: number; z: number; far: number[]; mean: number }
const SIDES = 24, GRAIN = 130;
function volcanoes(climate: (x: number, z: number) => Climate, { frame: FRAME }: Lattice): Volcano[] {
  const x0 = OX + FRAME.x0 * COLS * HW, z0 = OY + FRAME.y0 * ROWS * 75, nx = Math.floor((FRAME.x1 - FRAME.x0 + 1) * COLS * HW / GRAIN), nz = Math.floor((FRAME.y1 - FRAME.y0 + 1) * ROWS * 75 / GRAIN), left = new Set<number>(), out: Volcano[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (climate(x0 + i * GRAIN, z0 + j * GRAIN).fire > .5) left.add(j * nx + i);
  for (const first of left) {
    left.delete(first); const all = [first]; for (const k of all) for (const n of [k % nx ? k - 1 : -1, k % nx < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (left.delete(n)) all.push(n);
    if (all.length < 4) continue; const p = all.map(k => [x0 + k % nx * GRAIN, z0 + Math.floor(k / nx) * GRAIN]), x = p.reduce((s, v) => s + v[0], 0) / p.length, z = p.reduce((s, v) => s + v[1], 0) / p.length;
    const most = new Array<number>(SIDES).fill(0); for (const v of p) { const s = Math.round((Math.atan2(v[1] - z, v[0] - x) / (2 * Math.PI) + 1) * SIDES) % SIDES; most[s] = Math.max(most[s], Math.hypot(v[0] - x, v[1] - z)); }
    const far = most.map((v, i) => (v * 2 + most[(i + 1) % SIDES] + most[(i + SIDES - 1) % SIDES]) / 4); out.push({ x, z, far, mean: far.reduce((a, b) => a + b) / SIDES });
  } return out;
}
const around = (v: Volcano, a: number) => { const u = ((a / (2 * Math.PI)) % 1 + 1) % 1 * SIDES, i = Math.floor(u), t = u - i; return mix(v.far[i % SIDES], v.far[(i + 1) % SIDES], t * t * (3 - 2 * t)); };

/* ---------- fronts ---------- */
/** How an outline is drawn for one front, and how it changes with age. lean: which way its longer side lies, spin: how fast that turns. size, at, drift: of its three waves, how large each is, where it begins, and how fast it goes round. */
interface Cut { stretch: number; lean: number; spin: number; size: number[]; at: number[]; drift: number[] }
/** A front from its birth on. Its course is a straight line with swings laid over it (x and z of the speed they add, how fast they go and where they begin), so the middle is a sum over the age. r1, turning: it grows or shrinks to another radius between these hours. gx, gz, apart: as a part of something larger it parts from the rest (1) or comes to it (-1) in the same hours. from, till: when it is there, out of the life of the whole. */
interface Birth {
  id: string; kin: string; kind: Kind; x: number; z: number; t: number; life: number; vx: number; vz: number; swings: number[][]; wanders: boolean; seed: number; cut: Cut;
  r: number; r1: number; turning: [number, number]; gx: number; gz: number; apart: -1 | 0 | 1; from: number; till: number; grow: number; fade: number;
}
const WAVES = [2, 3, 5];
function shapeOf(c: Cut, age: number): Shape {
  const a = c.lean + c.spin * age, k = Math.sqrt(c.stretch), waves = WAVES.flatMap((_, i) => { const b = c.at[i] + c.drift[i] * age; return [c.size[i] * Math.cos(b), c.size[i] * Math.sin(b)]; }) as Shape['waves'];
  return { cs: Math.cos(a), sn: Math.sin(a), long: k, wide: 1 / k, waves };
}
const between = (R: () => number, a: number, b: number) => a + (b - a) * R();
/** An outline like no other: an oval with lobes, which changes as the hours go by. */
const cutOf = (R: () => number): Cut => ({ stretch: 1.15 + 1.5 * R() ** 2, lean: R() * TAU, spin: between(R, -.05, .05), size: [between(R, .08, .2), between(R, .1, .22), between(R, .05, .14)], at: [R() * TAU, R() * TAU, R() * TAU], drift: [between(R, -.09, .09), between(R, -.12, .12), between(R, -.14, .14)] });
/** The radius of a front that covers so many hexes from side to side. Its rim is too thin to be felt. */
const across = (hexes: number) => hexes * HEX / 1.76;

/** L: that of the world, for how far its weather reaches. Every square of the sky has the same chance, so there is as much weather over a hex in a small world as in a large one. */
export function weather(seed: number, climate: (x: number, z: number) => Climate, ground: (x: number, z: number) => Ground = () => ({ sea: .5, high: 0 }), L: Lattice = POINTY) {
  const { frame: FRAME, offshore } = L, X0 = OX + (FRAME.x0 - 1) * COLS * HW, Z0 = OY + (FRAME.y0 - 1) * ROWS * 75, NX = Math.ceil((FRAME.x1 - FRAME.x0 + 3) * COLS * HW / CELL), NZ = Math.ceil((FRAME.y1 - FRAME.y0 + 3) * ROWS * 75 / CELL);
  const slots = new Map<number, Birth[]>(), hot = volcanoes(climate, L), W = rng(Math.imul(seed + 3, 1103515245)); W();
  const wind = W() * TAU, upX = -Math.cos(wind), upZ = -Math.sin(wind); // most weather goes the way of this wind, all journey long
  /** How far a spot lies behind mountains, for weather that comes with the wind. */
  const lee = (x: number, z: number, high: number) => { let most = 0; for (let i = 1; i < 6; i++) most = Math.max(most, ground(x + upX * i * 110, z + upZ * i * 110).high * (1.1 - i * .12)); return clamp(most - high); };
  // Days of calm, then days of bad weather: how much is born goes up and down with the days, from knot to knot.
  const knot = (n: number) => { const R = rng(Math.imul(seed + 11, 2654435761) ^ Math.imul(n + 512, 1597334677)); R(); return R(); }, KNOT = 54;
  const mood = (t: number) => { const n = Math.floor(t / KNOT), u = t / KNOT - n; return .12 + 2.1 * mix(knot(n), knot(n + 1), u * u * (3 - 2 * u)) ** 1.5; };

  const fires = (t: number) => {
    const out: Front[] = [], now = Math.floor(t / SLOT), back = Math.ceil(26 / SLOT) + 1;
    const spark = (s: number, n: number) => { const R = rng(Math.imul(seed + 7, 668265263) ^ Math.imul(s + 4096, 374761393) ^ Math.imul(n + 1, 2246822519)); R(); return R() > .24 ? null : { R, b: (s + R()) * SLOT, life: 8 + 18 * R() }; };
    for (let s = now - back; s <= now; s++) hot.forEach((v, n) => {
      const it = spark(s, n); if (!it) return; const { R, b, life } = it; for (let e = s - back; e < s; e++) { const o = spark(e, n); if (o && o.b + o.life > b) return; } // one at a time to a volcano
      const age = t - b, grow = 1 + 1.5 * R(), fade = 1 + 2 * R(), a0 = R() * 2 * Math.PI, turn = (R() < .5 ? -1 : 1) * (28 + 42 * R()) / Math.max(250, v.mean * .75), sway = .16 + .2 * R(), phase = R() * 6.28, size = 210 + 120 * R(), look = R(); if (age <= 0 || age >= life) return;
      const spot = (h: number) => { const a = a0 + turn * h, d = around(v, a) * (.72 + .28 * Math.sin(h * sway + phase)); return [v.x + Math.cos(a) * d, v.z + Math.sin(a) * d]; }, [x, z] = spot(age), [x1, z1] = spot(age + .1), id = `ash,${s},${n}`;
      out.push({ id, kin: id, kind: 'ash', x, z, r: size * (.6 + .4 * step(0, grow, age)), shape: shapeOf(cutOf(R), age), power: step(0, grow, age) * (1 - step(life - fade, life, age)) * (.9 + .1 * Math.sin(age * 1.1 + phase)), vx: (x1 - x) * 10, vz: (z1 - z) * 10, wanders: true, seed: look, cold: 0, dry: 0 });
    }); return out;
  };

  /** What one square of the world brings forth in one slot. lot: 0 bad weather, 1 fair clouds, 2 a deep freeze. */
  function bear(slot: number, i: number, j: number, lot: number, out: Birth[]) {
    const R = rng(Math.imul(seed + 1, 374761393) ^ Math.imul(slot + 4096, 668265263) ^ Math.imul((i * 64 + j) * 3 + lot + 1, 1274126177)); R();
    const luck = R(), most = [.11, .2, .001][lot]; if (luck > most) return; // no land and no day makes for more than this
    const t = (slot + R()) * SLOT, x = X0 + (i + R()) * CELL, z = Z0 + (j + R()) * CELL, c = climate(x, z), { sea, high } = ground(x, z), id = `${slot},${i},${j},${lot}`, looks = R();
    const put = (kind: Kind, r: number, life: number, v: number, restless: number, more: Partial<Birth> = {}, mark = '') => {
      const stir = Math.min(3, life * .3), b: Birth = { id: id + mark, kin: id, kind, x, z, t, life, vx: 0, vz: 0, swings: [], wanders: restless > .4, seed: (looks + out.length * .37) % 1, cut: cutOf(R), r, r1: r, turning: [0, 1], gx: 0, gz: 0, apart: 0, from: 0, till: life, grow: stir * between(R, .5, 1), fade: stir * between(R, .4, 1), ...more };
      out.push(b); return b;
    };
    /** Mostly with the wind, now and then any way at all. */
    const course = () => R() < .14 ? R() * TAU : wind + (R() + R() + R() - 1.5) * 1.1;
    /** The more restless, the less it gets on, and the more it swings: it stalls, goes in loops, or comes back the way it went. */
    const go = (v: number, a: number, restless: number): Pick<Birth, 'vx' | 'vz' | 'swings'> => { v /= 1 + .35 * restless; const on = v * (1 - .5 * Math.min(1, restless)); return { vx: Math.cos(a) * on, vz: Math.sin(a) * on, swings: [.55, .3, .15].map((share, n) => { const b = R() * TAU, s = v * restless * share; return [Math.cos(b) * s, Math.sin(b) * s, TAU / between(R, 26 / (n + 1), 60 / (n + 1)), R() * TAU]; }) }; };

    if (lot === 2) { // slow, and it keeps its outline, so that there is relying on the ice
      if (offshore(x, z) > 0 || c.fire > .3 || luck > most * (.3 + .35 * sea + .35 * c.cold) * (1 - clamp(c.dry))) return;
      put('frost', across(between(R, 8, 25)), between(R, 72, LONGEST), 0, 0, { ...go(between(R, 0, 4), course(), 0), grow: between(R, 8, 14), fade: between(R, 16, 28) }); const { cut } = out.at(-1); cut.spin = 0; cut.drift = [0, 0, 0]; cut.size[2] *= .4; return;
    }
    if (lot === 1) { put('cloud', between(R, 110, 250), between(R, 5, 26), 0, 0, go(between(R, 25, 60), course(), .2 * R())); return; }
    const dry = lee(x, z, high); if (luck > .034 * mood(t) * (1 - .6 * dry) * (1 + .3 * high + .25 * (sea - .5))) return;
    const die = R(), storm = (.44 + .4 * c.wild) * (.85 + .3 * sea), fog = .14 + .4 * c.damp, kind: Kind = die < storm ? 'storm' : die < storm + fog ? 'fog' : 'rain';
    const wide = 1.1 * (25 / 1.1) ** R() ** 1.15, life = 1.2 * 80 ** R(), restless = R() < .5 ? .4 * R() : .5 + 1.8 * R(), v = kind === 'storm' ? between(R, 12, 90) : between(R, 6, 62), a = course(), plot = R(); // size, duration and the rest are drawn apart: a front of one hex may last for days
    if (kind === 'fog') { put('fog', across(Math.min(wide, 14)), life, 0, restless, go(between(R, 2, 20), a, restless)); return; }
    if (kind === 'storm' && plot < .2) { // a long line that comes broadside on: hard to go round, and soon over
      const k = between(R, 5, 9), b = put('storm', across(between(R, 9, 25)) / Math.sqrt(k), between(R, 4, 14), 0, 0, go(between(R, 50, 100), a, .1)); Object.assign(b.cut, { stretch: k, lean: a + Math.PI / 2 + between(R, -.25, .25), spin: 0, size: [.06, .07, .07] }); return;
    }
    const way = go(v, a, restless), r = across(wide);
    if (kind === 'storm' && plot < .68) { // a core in a wider rain: it is there from the start, or the rain grows into it
      const late = R() < .45 ? life * between(R, .25, .5) : life * .08; put('rain', r, life, 0, restless, way); put('storm', r * between(R, .42, .62), life, 0, restless, { ...way, from: late, till: life * between(R, .85, .97) }, '+'); return;
    }
    const pair = life > 6 && wide > 2.5 && (kind === 'storm' || plot < .4);
    if (!pair) { put(kind, r, life, 0, restless, way); return; }
    // One that becomes two, or two that become one. While they are one, one of them stands for both.
    const mid = life * between(R, .3, .5), long = Math.min(life * .35, 8), apart = R() < .5 ? 1 : -1, b = R() * TAU, far = Math.min(r * between(R, 1.5, 2.2), long * 90), small = r * between(R, .55, .8), other = r * between(R, .5, .75), hours: [number, number] = [mid, mid + long];
    const both = { ...way, turning: hours, apart, wanders: true } as const;
    put(kind, apart > 0 ? r : small, life, 0, restless, { ...both, r1: apart > 0 ? small : r, gx: Math.cos(b) * far * .5, gz: Math.sin(b) * far * .5 });
    put(kind, other, life, 0, restless, { ...both, r1: other, gx: -Math.cos(b) * far * .5, gz: -Math.sin(b) * far * .5, ...apart > 0 ? { from: mid, grow: long * .4 } : { till: mid + long, fade: long * .4 } }, '+');
  }
  const born = (slot: number) => {
    let out = slots.get(slot); if (out) return out; out = [];
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) for (const lot of [0, 1, 2]) bear(slot, i, j, lot, out);
    slots.set(slot, out); if (slots.size > 160) slots.delete(slots.keys().next().value as number); return out;
  };

  /** Every front there is at hour t of the party's clock. */
  return (t: number): Front[] => {
    const out = fires(t), now = Math.floor(t / SLOT), hour = (t % 24 + 24) % 24, sunny = step(8, 11, hour) * (1 - step(18, 21, hour)), chill: Front[] = [];
    for (let s = now - LONGEST / SLOT - 1; s <= now; s++) for (const b of born(s)) {
      const age = t - b.t; if (age <= b.from || age >= b.till) continue;
      let x = b.x + b.vx * age, z = b.z + b.vz * age, { vx, vz } = b; for (const [ax, az, w, p] of b.swings) { const k = (Math.sin(w * age + p) - Math.sin(p)) / w, c = Math.cos(w * age + p); x += ax * k; z += az * k; vx += ax * c; vz += az * c; }
      const turned = step(...b.turning, age); if (b.apart) { const k = b.apart > 0 ? turned : 1 - turned; x += b.gx * k; z += b.gz * k; }
      const frost = b.kind === 'frost', up = step(b.from, b.from + b.grow, age), c = climate(x, z), { sea, high } = ground(x, z); let r = mix(b.r, b.r1, turned) * (frost ? 1 : .6 + .4 * up), power = up * (1 - step(b.till - b.fade, b.till, age)); if (!frost) power *= .88 + .12 * Math.sin(age * .9 + b.seed * 40);
      if (b.kind === 'fog') power *= 1 - .75 * sunny * (1 - clamp(c.damp)); // the sun burns fog away, but not on the moors
      if (b.kind === 'storm') { power *= .8 + .2 * sea; r *= .92 + .16 * sea; } // storms feed on the sea
      if (b.kind === 'rain') { power *= 1 - .8 * lee(x, z, high) * clamp(1.5 - r / 700, .3, 1); r *= 1 + .2 * high; } // a range holds rain up, and it is dry behind it
      const f: Front = { id: b.id, kin: b.kin, kind: b.kind, x, z, r, shape: shapeOf(b.cut, age), power, vx, vz, wanders: b.wanders, seed: b.seed, cold: step(.25, .75, c.cold), dry: step(.25, .75, c.dry) }; out.push(f); if (frost) chill.push(f);
    }
    for (const f of chill) for (const o of out) if (o.kind === 'storm' || o.kind === 'rain') o.cold = Math.max(o.cold, f.power * (1 - step(.5, .95, deep(f, o.x - f.x, o.z - f.z)))); // what comes over a frozen land falls as snow
    return out;
  };
}

/* ---------- what the party makes of it ---------- */
type Look = Pick<Front, 'kind' | 'cold' | 'dry'>;
const form = (f: Look) => f.kind !== 'storm' && f.kind !== 'rain' ? 0 : f.dry > .5 ? 2 : f.cold > .5 ? 1 : 0;
export type Weathers = Sky | 'Clouds';
export const nameOf = (f: Look) => ({ storm: ['Storm', 'Blizzard', 'Sandstorm'], rain: ['Rain', 'Snow', 'Blowing dust'], fog: ['Fog'], cloud: ['Clouds'], ash: ['Firestorm'], frost: ['Deep freeze'] })[f.kind][form(f)] as Weathers;
/** What it does to those inside it, in short, if the rules tell that at all. */
export const effectOf = (f: Look, r: Pick<Rules, 'effects' | 'skies'> = RULES) => r.effects && r.skies[nameOf(f) as Sky]?.trim() || '';
/** How fast a party is in it, as a share of what it would be without: 1 where weather slows nobody. */
export const speedIn = (f: Look, r: Pick<Rules, 'free' | 'weatherSlows' | 'weatherSpeed'>) => !r.free && r.weatherSlows && r.weatherSpeed[nameOf(f) as Sky] || 1;
/** The colour that marks its hexes on the map. */
export const markOf = (f: Look) => f.kind === 'ash' ? '#ff6a00' : harsh(f) ? '#c0261c' : f.kind === 'fog' ? '#7d3fc4' : f.kind === 'frost' ? '#5fe0e6' : ['#1f63b8', '#2aa3cf', '#a8590c'][form(f)];
/** Whether it is reason enough to stop and think. */
export const harsh = (f: Look) => f.kind === 'storm' || f.kind === 'ash';

export interface Felt { front: Front; amount: number }
const LEAST = .2, rank = (f: Front, amount: number) => amount + +harsh(f) - +(f.kind === 'frost'); // what falls is felt before the frost it falls in
/** How strongly a front is felt at a spot. All that asks where the weather is asks this. */
const strength = (f: Front, x: number, z: number) => f.kind === 'cloud' ? 0 : f.power * (1 - step(.6, 1, deep(f, x - f.x, z - f.z)));
/** However small, a front is felt in all of the hex its middle is in: one between three hexes would else be over none. */
const inHex = (L: Lattice, f: Front, x: number, z: number) => { const k = HEX, near = Math.abs(x - f.x) < k && Math.abs(z - f.z) < k && f.kind !== 'cloud'; return near && key(...L.hexAt(x, z)) === key(...L.hexAt(f.x, f.z)) ? f.power : strength(f, x, z); };
/** Every hex with weather over it, and the front it feels: what feltAt says of its middle, for all hexes at once. */
export function reach(L: Lattice, fronts: Front[]) {
  const out = new Map<string, Felt & { q: number; r: number }>();
  for (const f of fronts) {
    if (f.kind === 'cloud' || f.power <= LEAST) continue; const [q0, r0] = L.hexAt(f.x, f.z), home = key(q0, r0), { cs, sn, long, wide } = f.shape, k = f.r * swell(f.shape), a = Math.ceil(k * (Math.abs(cs) * long + Math.abs(sn) * wide) / HEX) + 1, b = Math.ceil(k * (Math.abs(sn) * long + Math.abs(cs) * wide) / 75) + 1;
    for (let r = r0 - b; r <= r0 + b; r++) for (let q = q0 - a; q <= q0 + a; q++) { const k = key(q, r), amount = k === home ? f.power : strength(f, ...L.hexCentre(q, r)); if (amount <= LEAST) continue; const o = out.get(k); if (!o || rank(f, amount) > rank(o.front, o.amount)) out.set(k, { front: f, amount, q, r }); }
  } return out;
}
/** The strongest weather over a spot, if there is any to speak of. Fair clouds do not count. */
export function feltAt(L: Lattice, fronts: Front[], x: number, z: number): Felt | null {
  let best: Felt = null; for (const f of fronts) { const amount = inHex(L, f, x, z); if (amount > LEAST && (!best || rank(f, amount) > rank(best.front, best.amount))) best = { front: f, amount }; }
  return best;
}
/** The hexes a deep freeze has hold of, by their keys, and how hard from 0 to 1. Their water bears whoever walks on it, whatever else is over them. */
export const frozen = (L: Lattice, fronts: Front[]) => new Map([...reach(L, fronts.filter(f => f.kind === 'frost'))].map(([k, v]) => [k, v.amount]));

/** Whether there are clouds over a spot, fair ones or the rim of worse. */
export const clouded = (fronts: Front[], x: number, z: number) => fronts.some(f => f.kind !== 'frost' && f.power > LEAST && deep(f, x - f.x, z - f.z) < .8);

const WINDS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
/** Where this way on the land leads on the map, where north is at the top. */
export const compass = (L: Lattice, dx: number, dz: number) => { const [x, y] = L.toMap(dx, dz); return WINDS[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8]; };
/** hexes: from the spot to its near edge. eta: hours until it would arrive if it holds its course, or null when it would pass by, or nobody can tell. */
export interface Sighting { front: Front; hexes: number; from: string; to: string; eta: number | null }
/** Hours until a spot first lies inside a front that goes on as it goes now. */
function arrival(f: Front, x: number, z: number, most: number): number | null {
  const on = (h: number) => deep(f, x - f.x - f.vx * h, z - f.z - f.vz * h) < .8, v = Math.hypot(f.vx, f.vz); if (v < 1) return null; const gap = Math.min(.5, 40 / v);
  for (let h = gap; h <= most; h += gap) if (on(h)) { let a = h - gap, b = h; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (on(m)) b = m; else a = m; } return b; } return null;
}
/** What can be seen coming: the first to arrive or, when nothing is on its way, the nearest. */
export function sighted(L: Lattice, fronts: Front[], x: number, z: number, reach = 9): Sighting | null {
  let best: Sighting = null; const score = (s: Sighting) => (s.eta ?? 100 + s.hexes) - (harsh(s.front) ? 2 : 0);
  for (const f of fronts) {
    if (f.kind === 'cloud' || f.power < .15) continue; const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz); if (d - span(f) > (reach + 1) * HEX) continue; const in1 = deep(f, -dx, -dz), edge = in1 && d * .8 / in1; if (in1 <= .8 || (d - edge) / HEX > reach) continue;
    const eta = f.kind === 'ash' ? arrival(f, x, z, 5) : f.wanders ? null : arrival(f, x, z, 24); // a firestorm keeps turning, so its course says little for long
    const s = { front: f, hexes: Math.max(1, Math.round((d - edge) / HEX)), from: compass(L, dx, dz), to: compass(L, f.vx, f.vz), eta }; if (!best || score(s) < score(best)) best = s;
  }
  return best;
}
