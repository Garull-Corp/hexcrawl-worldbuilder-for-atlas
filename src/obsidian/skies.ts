// Puts the weather into the Atlas scene in front: the tint on its hexes and, if the GM wants it, Atlas's own moving weather. Both are kept out of Atlas's undo, and only what was put there by this is ever changed.
import { sheetOf } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import type { MapSheet } from '../generator/types';
import { footing, frontsOver, iceOver, omenOf } from '../map/omen';
import type { Omen } from '../map/omen';
import type { Rules } from '../map/rules';
import { markOf, reach } from '../map/weather';
import type { Front } from '../map/weather';
import type { State } from '../party/journey';
import { ICE, sceneWeather, tints } from './tint';
import type { Drawing, SceneWeather } from './tint';

/** As much of Atlas's store as is used here. An older Atlas may lack any of it, and then that part of the weather is left out. */
export interface SkyStore { temporal?: { getState(): { untracked?(job: () => void): void } }; getState(): { objects?: { drawings?: Record<string, unknown> }; setDrawings?(all: Record<string, unknown>): void; weather?: SceneWeather | null; setSceneWeather?(weather: SceneWeather | null): void } }
/** The moving weather that was last set in a scene, and for which front. */
export interface Aired { set: SceneWeather; front: string }

const OURS = 'hexcrawl-weather-';
const brief = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = h * 33 + s.charCodeAt(i) | 0; return (h >>> 0).toString(36); };
const alike = (a: SceneWeather, b: SceneWeather) => a.kind === b.kind && a.direction === b.direction && a.speed === b.speed && a.density === b.density;

/** The drawings there should be in a scene: the GM's as they are, and these in place of the last ones. Each is named after its looks, so nothing is written while nothing changes. Null when all is as it should be. */
export function redrawn(now: Record<string, unknown>, wanted: Drawing[], timestamp = Date.now()): Record<string, unknown> | null {
  const named = new Map(wanted.map(d => [OURS + brief(JSON.stringify(d)), d])), ours = Object.keys(now).filter(id => id.startsWith(OURS)); if (ours.length === named.size && ours.every(id => named.has(id))) return null;
  return { ...Object.fromEntries(Object.entries(now).filter(([id]) => !id.startsWith(OURS))), ...Object.fromEntries([...named].map(([id, d]) => [id, { id, kind: 'drawing', timestamp, ...d }])) };
}
/** What becomes of a scene's moving weather. set: what Atlas is to show from now on, or nothing where it is left as it is. aired: what to remember of it, the very same as before while nothing changes, so that nothing is saved. */
export function aired(now: SceneWeather | null, was: Aired | undefined, wanted: SceneWeather | null, front: string): { set?: SceneWeather | null; aired?: Aired } {
  const ours = !!now && !!was && alike(now, was.set); if (now && !ours) return {}; // the GM has set another
  if (!wanted) return ours ? { set: null } : {}; if (!now && was?.front === front) return { aired: was }; // the GM took it away: it stays away until other weather comes
  return ours && alike(now, wanted) ? { aired: was.front === front ? was : { set: was.set, front } } : { set: wanted, aired: { set: wanted, front } };
}

export class Skies {
  private known: { of: string; at: (t: number) => Front[] } | null = null;
  /** moving: the GM wants Atlas's own weather too. */
  constructor(private rest: { land(): MapSheet[]; readonly grid: Lattice; readonly rules: Rules; readonly moving: boolean; readonly lies: (q: number, r: number) => boolean }) {}
  /** The land may be another one. */
  forget() { this.known = null; }
  /** The weather of a journey at some hour, and none while it is switched off. */
  at(S: State, t = S.t): Front[] { if (S.weather === false) return []; const of = `${S.sky}/${S.wild}`; if (this.known?.of !== of) this.known = { of, at: frontsOver(this.rest.land(), S) }; return this.known.at(t); }
  /** Brings the scene in line with the journey, and tells what the party makes of the sky, or nothing when the weather is switched off. water: whether there is water in a hex, which a deep freeze turns to ice. */
  show(S: State, store: SkyStore, k: { sky?: Aired }, water: (q: number, r: number) => boolean = () => false): Omen | null {
    const L = this.rest.grid, { lies } = this.rest, fronts = S.weather === false ? null : this.at(S), ice = iceOver(L, t => this.at(S, t)), omen = fronts && omenOf(L, fronts, ...L.hexCentre(S.q, S.r), this.rest.rules, footing(S, ice.holds, this.rest.rules)), s = store.getState(), past = store.temporal?.getState();
    if (s.setDrawings && s.objects?.drawings && past?.untracked) {
      const marks = [...reach(L, fronts ?? []).values()].filter(({ q, r }) => L.onContinent(...sheetOf(q, r)) && lies(q, r)).map(({ q, r, front }) => ({ q, r, color: markOf(front) })), seen = new Set(S.seen), firm = [...fronts ? ice.then(S.t).keys() : []].map(k => k.split(',').map(Number) as [number, number]).filter(h => L.onContinent(...sheetOf(...h)) && water(...h)).map(([q, r]) => ({ q, r, color: ICE })), all = redrawn(s.objects.drawings, [...tints(L, firm, seen), ...tints(L, marks, seen)]); if (all) past.untracked(() => s.setDrawings(all));
    }
    if (s.setSceneWeather) { const over = this.rest.moving ? omen?.over ?? null : null, next = aired(s.weather ?? null, k.sky, sceneWeather(L, over), over?.front.id ?? ''); if (next.aired) k.sky = next.aired; else delete k.sky; if (next.set !== undefined) s.setSceneWeather(next.set); }
    return omen;
  }
}
