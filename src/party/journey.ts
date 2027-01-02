// A journey as the map sees it: read once when the map opens, written after everything that happens.
import { sheetOf } from '../generator/hex';
import type { Spot } from '../generator/types';
import type { Met } from './encounters';
import type { Entry } from './log';
import type { Supplies } from './supplies';

/** Where a party is, in which hour, how tired, and by what means it travels (mode: its id in the rules); the hexes it has explored, the sheets it has charted, and the seeds of its own land and weather; whether it walked onto ice, whether it was set down here (placed) while no map was there to see on what, and the storms that have stopped it already, by what their parts share (kin in weather.ts); what it did, for the travel log; what it has to eat and drink, once somebody has that counted; then how the map is to be seen. */
export interface State {
  q: number; r: number; t: number; walked: number; rested: number; pushed: number; still?: number; miles: number; pace: number; mode: string; skis?: boolean; crew?: boolean; fog: boolean; seen: string[]; sheets: string[]; v: number; wild: number; sky: number; met?: Met; ice?: boolean; placed?: boolean; braved?: string[]; log?: Entry[]; supplies?: Supplies;
  grid?: boolean; nums?: boolean; markers?: boolean; fine?: boolean; soft?: boolean; weather?: boolean; auto?: boolean;
}

export interface Journey {
  /** What was saved, or null for a party that has not set out; and how this device likes to see the map. */
  read(): { state: State | null; view: Partial<State> };
  write(S: State): void;
}

// The party's own: these travel with it from device to device. Land is grown again from wild and sheets, so those two belong together.
const PARTY: (keyof State)[] = ['q', 'r', 't', 'walked', 'rested', 'pushed', 'still', 'miles', 'pace', 'mode', 'skis', 'crew', 'fog', 'seen', 'sheets', 'v', 'wild', 'sky', 'met', 'ice', 'placed', 'braved', 'log', 'supplies'];
// The device's own: a phone does without the fine detail that a desktop shows.
const VIEW: (keyof State)[] = ['grid', 'nums', 'markers', 'fine', 'soft', 'weather', 'auto'];
const pick = (s: Partial<State> | null, keys: (keyof State)[]) => Object.fromEntries(keys.filter(k => s?.[k] !== undefined).map(k => [k, s[k]])) as Partial<State>;

// What a journey, a rest or a wait changes, and Undo therefore takes back. Of the log it is enough to know how long it was, for it only grows. Not the pace, the skis, the crew, nor what the GM hides.
const STEP: (keyof State)[] = ['q', 'r', 't', 'walked', 'rested', 'pushed', 'still', 'miles', 'mode', 'seen', 'met', 'ice', 'braved', 'supplies'];
export type Step = Partial<State> & { logged?: number };

export const partyOf = (s: Partial<State> | null) => pick(s, PARTY) as State, stepOf = (s: Partial<State> | null): Step => ({ ...pick(s, STEP), ...s?.log && { logged: s.log.length } }), viewOf = (s: Partial<State> | null) => pick(s, VIEW);
/** Puts a journey back to such a step. What was not there at the time is gone again. */
export const back = (S: State, { logged = 0, ...to }: Step) => { S.met = S.ice = S.braved = S.supplies = undefined; if (S.log) S.log = S.log.slice(0, logged); Object.assign(S, to); };
/** Whether this storm is a new one to the party, which then knows it. The parts of one that splits are one, and so is one that comes back. */
export const meetStorm = (S: Pick<State, 'braved'>, kin: string) => { if (S.braved?.includes(kin)) return false; S.braved = [...S.braved ?? [], kin].slice(-20); return true; };
/** Whether two journeys are at the same point. Their keys may stand in another order, so they are laid out alike first. */
export const same = (a: Partial<State> | null, b: Partial<State> | null) => JSON.stringify(partyOf(a)) === JSON.stringify(partyOf(b));

/** A journey that begins in this hex, on the first morning, in land of its own. */
export const setOut = (at: Spot): State => { const seed = () => 1 + Math.floor(Math.random() * 1e6); return { q: at[0], r: at[1], t: 8, walked: 0, rested: 8, pushed: 0, still: 8, miles: 0, pace: 1, mode: 'foot', fog: true, seen: [], sheets: [sheetOf(...at).join()], v: 3, wild: seed(), sky: seed() }; };

// Named after the first map there was. Journeys and settings are saved under it, so the name stays.
const STORE = 'bano-fjord-3d', VIEWS = STORE + ':view';
/** Where this device keeps what is its own: how it likes to see the map, and on the web page the worlds and their journeys too. null takes a thing away. */
export interface Store { get(k: string): unknown; set(k: string, v: unknown): void }
const memory = new Map<string, string>(); let store: Store = { get: k => JSON.parse(memory.get(k) ?? 'null') as unknown, set: (k, v) => { memory.set(k, JSON.stringify(v)); } };
/** The plugin and the web page each say where that is. Until then it is known for as long as the page is open. */
export const storeIn = (to: Store) => { store = to; };
export const recall = <T = State>(k: string): T | null => { try { return store.get(k) as T | null; } catch { return null; } };
export const remember = (k: string, v: unknown) => { try { store.set(k, v ?? null); } catch { /* there is no room, or nothing is kept here */ } };
export const views = { get: (): Partial<State> => recall(VIEWS) || {}, set: (S: Partial<State>) => remember(VIEWS, viewOf(S)) };

/** A journey kept in this browser alone, under a name of its own. */
export const keptAs = (store: string): Journey => ({
  read() { const s = recall(store); return { state: s && partyOf(s), view: { ...viewOf(s), ...views.get() } }; },
  write(S) { views.set(S); remember(store, partyOf(S)); },
});
/** The journey of no party in particular. */
export const local = keptAs(STORE);
