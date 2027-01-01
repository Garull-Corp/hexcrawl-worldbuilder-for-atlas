// The weather: round fronts that form somewhere, travel on a course of their own and die out again, all by chance.
// Everything follows from the party's seed and its clock. So nobody knows what comes, yet it is the same on every device, it is still
// there after a reload, and taking a move back takes the weather back too. No DOM and no three.js.
import { COLS, FRAME, HW, OX, OY, ROWS, clamp, mix, key, rng, step } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import { RULES, type Rules, type Sky } from './rules';

/** How a country bends the weather, each from 0 to 1. cold: rain falls as snow. dry: dust instead. damp: fog lingers. wild: more storms. fire: volcanic. */
export interface Climate { cold: number; dry: number; damp: number; wild: number; fire: number }
export type Kind = 'storm' | 'rain' | 'fog' | 'cloud' | 'ash';
/** One front as it is at some hour. r: its radius, in world units. power: 0 to 1, how far it has grown. vx, vz: units an hour. seed: 0 to 1, for its looks. */
export interface Front { id: string; kind: Kind; x: number; z: number; r: number; power: number; vx: number; vz: number; seed: number; cold: number; dry: number }
interface Birth { id: string; kind: Kind; x: number; z: number; r: number; t: number; life: number; grow: number; fade: number; speed: number; course: number; bend: number; seed: number }

export const HEX = HW; // from one hex to the next, 6 miles
const SLOT = 3, CELL = 1100, LONGEST = 30; // every so many hours each square of the world may bring forth a front; none lives longer
const X0 = OX + (FRAME.x0 - 1) * COLS * HW, Z0 = OY + (FRAME.y0 - 1) * ROWS * 75, NX = Math.ceil((FRAME.x1 - FRAME.x0 + 3) * COLS * HW / CELL), NZ = Math.ceil((FRAME.y1 - FRAME.y0 + 3) * ROWS * 75 / CELL);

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
function volcanoes(climate: (x: number, z: number) => Climate): Volcano[] {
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

export function weather(seed: number, climate: (x: number, z: number) => Climate) {
  const slots = new Map<number, Birth[]>(), hot = volcanoes(climate);
  const fires = (t: number) => {
    const out: Front[] = [], now = Math.floor(t / SLOT), back = Math.ceil(26 / SLOT) + 1;
    const spark = (s: number, n: number) => { const R = rng(Math.imul(seed + 7, 668265263) ^ Math.imul(s + 4096, 374761393) ^ Math.imul(n + 1, 2246822519)); R(); return R() > .24 ? null : { R, b: (s + R()) * SLOT, life: 8 + 18 * R() }; };
    for (let s = now - back; s <= now; s++) hot.forEach((v, n) => {
      const it = spark(s, n); if (!it) return; const { R, b, life } = it; for (let e = s - back; e < s; e++) { const o = spark(e, n); if (o && o.b + o.life > b) return; } // one at a time to a volcano
      const age = t - b, grow = 1 + 1.5 * R(), fade = 1 + 2 * R(), a0 = R() * 2 * Math.PI, turn = (R() < .5 ? -1 : 1) * (28 + 42 * R()) / Math.max(250, v.mean * .75), sway = .16 + .2 * R(), phase = R() * 6.28, size = 210 + 120 * R(), look = R(); if (age <= 0 || age >= life) return;
      const spot = (h: number) => { const a = a0 + turn * h, d = around(v, a) * (.72 + .28 * Math.sin(h * sway + phase)); return [v.x + Math.cos(a) * d, v.z + Math.sin(a) * d]; }, [x, z] = spot(age), [x1, z1] = spot(age + .1);
      out.push({ id: `ash,${s},${n}`, kind: 'ash', x, z, r: size * (.6 + .4 * step(0, grow, age)), power: step(0, grow, age) * (1 - step(life - fade, life, age)) * (.9 + .1 * Math.sin(age * 1.1 + phase)), vx: (x1 - x) * 10, vz: (z1 - z) * 10, seed: look, cold: 0, dry: 0 });
    }); return out;
  };
  const born = (slot: number) => {
    let out = slots.get(slot); if (out) return out; out = [];
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) for (const fair of [0, 1]) {
      const R = rng(Math.imul(seed + 1, 374761393) ^ Math.imul(slot + 4096, 668265263) ^ Math.imul((i * 64 + j) * 2 + fair + 1, 1274126177)); R();
      if (R() > (fair ? .2 : .13)) continue;
      const x = X0 + (i + R()) * CELL, z = Z0 + (j + R()) * CELL, c = climate(x, z), die = R(), storm = .32 + .4 * c.wild, fog = .14 + .4 * c.damp;
      const kind: Kind = fair ? 'cloud' : die < storm ? 'storm' : die < storm + fog ? 'fog' : 'rain', [r0, r1, v0, v1] = { storm: [190, 380, 38, 95], rain: [200, 400, 25, 65], fog: [170, 320, 4, 20], cloud: [110, 250, 25, 60] }[kind];
      const life = 6 + (LONGEST - 6) * R() ** 1.6, most = Math.min(3, life * .3);
      out.push({ id: `${slot},${i},${j},${fair}`, kind, x, z, r: r0 + (r1 - r0) * R(), t: (slot + R()) * SLOT, life, grow: most * (.5 + .5 * R()), fade: most * (.4 + .6 * R()), speed: v0 + (v1 - v0) * R(), course: R() * Math.PI * 2, bend: (R() - .5) * .11, seed: R() });
    }
    slots.set(slot, out); if (slots.size > 60) slots.delete(slots.keys().next().value as number); return out;
  };

  /** Every front there is at hour t of the party's clock. */
  return (t: number): Front[] => {
    const out = fires(t), now = Math.floor(t / SLOT), hour = (t % 24 + 24) % 24, sunny = step(8, 11, hour) * (1 - step(18, 21, hour));
    for (let s = now - LONGEST / SLOT - 1; s <= now; s++) for (const b of born(s)) {
      const age = t - b.t; if (age <= 0 || age >= b.life) continue;
      const a = b.course, e = a + b.bend * age, k = b.speed / b.bend, straight = Math.abs(b.bend) < 1e-4; // its course is a wide bow
      const x = b.x + (straight ? Math.cos(a) * b.speed * age : k * (Math.sin(e) - Math.sin(a))), z = b.z + (straight ? Math.sin(a) * b.speed * age : k * (Math.cos(a) - Math.cos(e))), c = climate(x, z);
      let power = step(0, b.grow, age) * (1 - step(b.life - b.fade, b.life, age)) * (.88 + .12 * Math.sin(age * .9 + b.seed * 40)); if (b.kind === 'fog') power *= 1 - .75 * sunny * (1 - clamp(c.damp)); // the sun burns fog away, but not on the moors
      out.push({ id: b.id, kind: b.kind, x, z, r: b.r * (.6 + .4 * step(0, b.grow, age)), power, vx: Math.cos(e) * b.speed, vz: Math.sin(e) * b.speed, seed: b.seed, cold: step(.25, .75, c.cold), dry: step(.25, .75, c.dry) });
    }
    return out;
  };
}

/* ---------- what the party makes of it ---------- */
type Look = Pick<Front, 'kind' | 'cold' | 'dry'>;
const form = (f: Look) => f.kind === 'fog' || f.kind === 'cloud' || f.kind === 'ash' ? 0 : f.dry > .5 ? 2 : f.cold > .5 ? 1 : 0;
export type Weathers = Sky | 'Clouds';
export const nameOf = (f: Look) => ({ storm: ['Storm', 'Blizzard', 'Sandstorm'], rain: ['Rain', 'Snow', 'Blowing dust'], fog: ['Fog'], cloud: ['Clouds'], ash: ['Firestorm'] })[f.kind][form(f)] as Weathers;
/** What it does to those inside it, in short, if the rules tell that at all. */
export const effectOf = (f: Look, r: Pick<Rules, 'effects' | 'skies'> = RULES) => r.effects && r.skies[nameOf(f) as Sky]?.trim() || '';
/** The colour that marks its hexes on the map. */
export const markOf = (f: Look) => f.kind === 'ash' ? '#ff6a00' : harsh(f) ? '#c0261c' : f.kind === 'fog' ? '#7d3fc4' : ['#1f63b8', '#2aa3cf', '#a8590c'][form(f)];
/** Whether it is reason enough to stop and think. */
export const harsh = (f: Look) => f.kind === 'storm' || f.kind === 'ash';

export interface Felt { front: Front; amount: number }
const strength = (f: Front, x: number, z: number) => f.kind === 'cloud' ? 0 : f.power * (1 - step(f.r * .6, f.r, Math.hypot(f.x - x, f.z - z))), LEAST = .2, rank = (f: Front, amount: number) => amount + +harsh(f);
/** Every hex with weather over it, and the front it feels: what feltAt says of its middle, for all hexes at once. */
export function reach(L: Lattice, fronts: Front[]) {
  const out = new Map<string, Felt & { q: number; r: number }>();
  for (const f of fronts) {
    if (f.kind === 'cloud' || f.power <= LEAST) continue; const [q0, r0] = L.hexAt(f.x, f.z), n = Math.ceil(f.r / 75) + 1;
    for (let r = r0 - n; r <= r0 + n; r++) for (let q = q0 - n; q <= q0 + n; q++) { const amount = strength(f, ...L.hexCentre(q, r)); if (amount <= LEAST) continue; const k = key(q, r), o = out.get(k); if (!o || rank(f, amount) > rank(o.front, o.amount)) out.set(k, { front: f, amount, q, r }); }
  } return out;
}
/** The strongest weather over a spot, if there is any to speak of. Fair clouds do not count. */
export function feltAt(fronts: Front[], x: number, z: number): Felt | null {
  let best: Felt = null; for (const f of fronts) { const amount = strength(f, x, z); if (amount > LEAST && (!best || rank(f, amount) > rank(best.front, best.amount))) best = { front: f, amount }; }
  return best;
}

/** Whether there are clouds over a spot, fair ones or the rim of worse. */
export const clouded = (fronts: Front[], x: number, z: number) => fronts.some(f => f.power > LEAST && Math.hypot(f.x - x, f.z - z) < f.r * .8);

const WINDS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
/** Where this way on the land leads on the map, where north is at the top. */
export const compass = (L: Lattice, dx: number, dz: number) => { const [x, y] = L.toMap(dx, dz); return WINDS[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8]; };
/** hexes: from the spot to its near edge. eta: hours until it would arrive if it holds its course, or null when it would pass by. */
export interface Sighting { front: Front; hexes: number; from: string; to: string; eta: number | null }
/** What can be seen coming: the first to arrive or, when nothing is on its way, the nearest. */
export function sighted(L: Lattice, fronts: Front[], x: number, z: number, reach = 9): Sighting | null {
  let best: Sighting = null; const score = (s: Sighting) => (s.eta ?? 100 + s.hexes) - (harsh(s.front) ? 2 : 0);
  for (const f of fronts) {
    if (f.kind === 'cloud' || f.power < .15) continue; const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz), edge = f.r * .8; if (d <= edge || (d - edge) / HEX > reach) continue;
    const vv = f.vx ** 2 + f.vz ** 2, b = dx * f.vx + dz * f.vz, q = b * b - vv * (d * d - edge * edge), eta = b < 0 && q > 0 ? (-b - Math.sqrt(q)) / vv : null; // when the spot first lies inside it; a firestorm keeps turning, so its course says little for long
    const s = { front: f, hexes: Math.max(1, Math.round((d - edge) / HEX)), from: compass(L, dx, dz), to: compass(L, f.vx, f.vz), eta: eta != null && eta < (f.kind === 'ash' ? 5 : 24) ? eta : null }; if (!best || score(s) < score(best)) best = s;
  }
  return best;
}
