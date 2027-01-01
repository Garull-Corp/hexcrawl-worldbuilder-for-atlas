// The weather of a journey, and what it is called: the same for the 3D map, for its sky dial, and for the flat map in Atlas. No DOM and no three.js.
import type { Lattice } from '../generator/hex';
import { newWorld } from '../generator/world';
import type { MapSheet } from '../generator/types';
import { RULES } from './rules';
import type { Rules } from './rules';
import { climateOf, effectOf, feltAt, nameOf, sighted, weather } from './weather';
import type { Felt, Front } from './weather';

/** The weather over this land for a party with these seeds: every front there is at some hour of its clock. */
export const frontsOver = (maps: MapSheet[], { sky, wild }: { sky: number; wild: number }) => { const world = newWorld(maps, wild); return weather(sky, (x, z) => climateOf(world.countryAt(x, z))); };

/** What a party makes of the sky. front: the one over it or, if there is none, the one it sees coming. words: what is there, in a line. effect: what it does to those inside it. */
export interface Omen { over: Felt | null; front: Front | null; words: string; effect: string }
export function omenOf(L: Lattice, fronts: Front[], x: number, z: number, rules: Pick<Rules, 'effects' | 'skies'> = RULES): Omen {
  const over = feltAt(fronts, x, z); if (over) return { over, front: over.front, words: `${nameOf(over.front)} over the party.`, effect: effectOf(over.front, rules) };
  const s = sighted(L, fronts, x, z); if (!s) return { over, front: null, words: 'No bad weather in sight.', effect: '' }; const f = s.front;
  return { over, front: f, words: `${nameOf(f)} ${s.hexes} hex${s.hexes > 1 ? 'es' : ''} ${s.from}. ${s.eta != null ? `Coming this way, about ${Math.max(1, Math.round(s.eta))} h off` : f.kind === 'ash' ? 'Circling the burning lands' : `Heading ${s.to}, passing by`}.`, effect: '' };
}
