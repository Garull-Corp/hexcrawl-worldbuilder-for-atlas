// The weather of a journey, and what it is called: the same for the 3D map, for its sky dial, and for the flat map in Atlas. No DOM and no three.js.
import { COLS, HW, OX, OY, ROWS, clamp, key, mix } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import { newWorld } from '../generator/world';
import type { MapSheet, World } from '../generator/types';
import { RULES, canGo, meansOf } from './rules';
import type { Rules } from './rules';
import { climateOf, clouded, effectOf, feltAt, frozen, nameOf, sighted, weather } from './weather';
import type { Felt, Front, Ground, Weathers } from './weather';

/** Where the sea and the mountains lie, as the weather feels them: from afar, and with soft edges. Only what is known of the world from its start may count, or the weather would change as land is charted:
 *  of a generated world all of it, and of drawn maps those maps alone. Wild land between them counts as neither near the sea nor far from it. */
export function groundOf(W: Pick<World, 'hexes' | 'hex'>): (x: number, z: number) => Ground {
  const { frame: FRAME, offshore } = W.hex, GRAIN = 130, x0 = OX + (FRAME.x0 - 1) * COLS * HW, z0 = OY + (FRAME.y0 - 1) * ROWS * 75, nx = Math.ceil((FRAME.x1 - FRAME.x0 + 3) * COLS * HW / GRAIN) + 1, nz = Math.ceil((FRAME.y1 - FRAME.y0 + 3) * ROWS * 75 / GRAIN) + 1, size = nx * nz;
  const n = new Float32Array(size), wet = new Float32Array(size), tall = new Float32Array(size);
  for (const h of W.hexes.values()) { const [x, z] = W.hex.hexCentre(h.q, h.r), k = Math.round((z - z0) / GRAIN) * nx + Math.round((x - x0) / GRAIN); n[k]++; if (h.t === 'water' && !h.molten) wet[k]++; if (h.t === 'mountain') tall[k]++; }
  for (let k = 0; k < size; k++) if (n[k]) { wet[k] /= n[k]; tall[k] /= n[k]; } else wet[k] = offshore(x0 + k % nx * GRAIN, z0 + Math.floor(k / nx) * GRAIN) > 1300 ? 1 : .5;
  const soft = (a: Float32Array, times: number) => { let from = a; for (let i = 0; i < times; i++) for (const by of [1, nx]) { const to = new Float32Array(size); for (let k = 0; k < size; k++) { const at = by === 1 ? k % nx : Math.floor(k / nx), last = by === 1 ? nx - 1 : nz - 1; to[k] = (from[at ? k - by : k] + 2 * from[k] + from[at < last ? k + by : k]) / 4; } from = to; } return from; };
  const sea = soft(wet, 3), high = soft(tall, 1);
  return (x, z) => {
    const u = clamp((x - x0) / GRAIN, 0, nx - 1.001), v = clamp((z - z0) / GRAIN, 0, nz - 1.001), i = u | 0, j = v | 0, k = j * nx + i, a = u - i, b = v - j, at = (f: Float32Array) => mix(mix(f[k], f[k + 1], a), mix(f[k + nx], f[k + nx + 1], a), b);
    return { sea: at(sea), high: at(high) };
  };
}

/** The weather over this land for a party with these seeds: every front there is at some hour of its clock. */
export const frontsOver = (maps: MapSheet[], { sky, wild }: { sky: number; wild: number }) => { const world = newWorld(maps, wild); return weather(sky, (x, z) => climateOf(world.countryAt(x, z)), groundOf(world), world.hex); };

/* ---------- ice ---------- */
/** The ice there is at some hour. What was last asked for is kept, since a way over it is looked for hex by hex. */
export function iceOver(L: Lattice, fronts: (t: number) => Front[]) {
  let at = NaN, held = new Map<string, number>(); const then = (t: number) => { if (t !== at) { held = frozen(L, fronts(t)); at = t; } return held; };
  return { then, /** The weather is another one now. */ forget: () => { at = NaN; }, /** Whether a freeze has hold of this hex, so that its water bears a party. */ holds: (q: number, r: number, t: number) => then(t).has(key(q, r)) };
}
/** How many hours ahead a party on the ice is told that it will not last: as long as a night's rest. */
export const WARNING = 8;
/** What is to be said of the ice under a party that walked onto it. A party that can go on by water has no need of it. */
export function footing(S: { q: number; r: number; t: number; mode: string; ice?: boolean }, holds: (q: number, r: number, t: number) => boolean, rules: Pick<Rules, 'means'> = RULES) {
  if (!S.ice || canGo(meansOf(rules, S.mode, true), true)) return '';
  return !holds(S.q, S.r, S.t) ? 'The ice under the party has broken up.' : holds(S.q, S.r, S.t + WARNING) ? 'The party stands on ice.' : `The ice under the party is cracking. It will not hold for another ${WARNING} h.`;
}

/** What a party makes of the sky. front: the one over it or, if there is none, the one it sees coming. words: what is there, in a line. effect: what it does to those inside it. looks: what the sky dial shows. */
export interface Omen { looks: Weathers | 'Clear'; over: Felt | null; front: Front | null; words: string; effect: string }
/** ice: what footing says. */
export function omenOf(L: Lattice, fronts: Front[], x: number, z: number, rules: Pick<Rules, 'effects' | 'skies'> = RULES, ice = ''): Omen {
  const over = feltAt(L, fronts, x, z), looks = over ? nameOf(over.front) : clouded(fronts, x, z) ? 'Clouds' : 'Clear', told = (o: Omit<Omen, 'looks'>): Omen => ({ ...o, looks, words: [o.words, ice].filter(Boolean).join(' ') });
  if (over) return told({ over, front: over.front, words: `${nameOf(over.front)} over the party.`, effect: effectOf(over.front, rules) });
  const s = sighted(L, fronts, x, z); if (!s) return told({ over, front: null, words: 'No bad weather in sight.', effect: '' }); const f = s.front;
  const goes = s.eta != null ? `Coming this way, about ${Math.max(1, Math.round(s.eta))} h off` : f.kind === 'ash' ? 'Circling the burning lands' : f.wanders ? 'It wanders, and nobody can tell where to' : f.kind === 'frost' ? 'It hardly moves' : `Heading ${s.to}, passing by`;
  return told({ over, front: f, words: `${nameOf(f)} ${s.hexes} hex${s.hexes > 1 ? 'es' : ''} ${s.from}. ${goes}.`, effect: '' });
}
