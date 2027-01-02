// The weather over the flat map of a journey: what the party makes of the sky, and the drawings that show it on the hexes. In Atlas they go into the scene (obsidian/skies.ts), and where there is no Atlas the map draws them itself (viewer.ts).
import { sheetOf } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import type { MapSheet } from '../generator/types';
import type { State } from '../party/journey';
import { footing, frontsOver, iceOver, omenOf } from './omen';
import type { Omen } from './omen';
import type { Rules } from './rules';
import { ICE, tints } from './tint';
import type { Drawing } from './tint';
import { markOf, reach } from './weather';
import type { Front } from './weather';

/** What the weather goes by. land: what the land is made from. lies: which hexes are on the map. */
export interface Under { land(): MapSheet[]; readonly grid: Lattice; readonly rules: Rules; readonly lies: (q: number, r: number) => boolean }

export class Overcast<U extends Under = Under> {
  private known: { of: string; at: (t: number) => Front[] } | null = null;
  constructor(protected rest: U) {}
  /** The land may be another one. */
  forget() { this.known = null; }
  /** The weather of a journey at some hour, and none while it is switched off. */
  at(S: State, t = S.t): Front[] { if (S.weather === false) return []; const of = `${S.sky}/${S.wild}`; if (this.known?.of !== of) this.known = { of, at: frontsOver(this.rest.land(), S) }; return this.known.at(t); }
  /** What the party makes of the sky, or nothing when the weather is switched off, and what makes the drawings. water: whether there is water in a hex, which a deep freeze turns to ice. */
  now(S: State, water: (q: number, r: number) => boolean = () => false): { omen: Omen | null; drawn: () => Drawing[] } {
    const L = this.rest.grid, { lies } = this.rest, fronts = S.weather === false ? null : this.at(S), ice = iceOver(L, t => this.at(S, t)), on = (q: number, r: number) => L.onContinent(...sheetOf(q, r));
    return {
      omen: fronts && omenOf(L, fronts, ...L.hexCentre(S.q, S.r), this.rest.rules, footing(S, ice.holds, this.rest.rules)),
      drawn: () => {
        const marks = [...reach(L, fronts ?? []).values()].filter(({ q, r }) => on(q, r) && lies(q, r)).map(({ q, r, front }) => ({ q, r, color: markOf(front) })), seen = new Set(S.seen);
        const firm = [...fronts ? ice.then(S.t).keys() : []].map(k => k.split(',').map(Number) as [number, number]).filter(h => on(...h) && water(...h)).map(([q, r]) => ({ q, r, color: ICE })); return [...tints(L, firm, seen), ...tints(L, marks, seen)];
      },
    };
  }
}
