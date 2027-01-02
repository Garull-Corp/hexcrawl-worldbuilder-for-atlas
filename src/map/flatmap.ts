// A generated world while only its flat map is on screen. It answers whatever is asked of the 3D map (LiveMap), but from the chart and the journey alone, so that a token can be moved on the flat map,
// by the GM or by a player online, without any 3D land in the background. Time goes by on it when the party rests or waits, and when the GM has the time of a move counted, all with the same sums as on the 3D map; a token that is moved takes none by itself.
import { charted, homeOf, type Chart } from '../generator/chart';
import { key, latticeOf } from '../generator/hex';
import { SHUT, openIn } from '../generator/shards';
import type { Hex, Spot } from '../generator/types';
import { kindOf } from '../generator/world';
import type { LiveMap } from './bridge';
import { iceOver } from './omen';
import { middle } from './places';
import { MET, lateTold, pairsOf, savesTold, travels } from './travel';
import type { Country, Trip } from './travel';
import type { Front } from './weather';
import { camped, daylight, idled, longTold, spanAt, stamina, worn, type Walk } from './clock';
import { aboard, canGo, choiceOf, leaps, meansOf } from './rules';
import type { Means, Rules } from './rules';
import type { Almanac } from '../party/calendar';
import { rest, stay } from '../party/encounters';
import type { Encounters, Met, Onward } from '../party/encounters';
import { back, setOut, stepOf } from '../party/journey';
import type { Journey, State } from '../party/journey';
import { recorder } from '../party/log';
import { tally } from '../party/sheets';
import type { Offer, Tally } from '../party/sheets';
import { consume, warning } from '../party/supplies';
import type { Supplies } from '../party/supplies';

/** What the GM's bar shows. stamina: none where nobody tires. long: what a long rest would take. undo: there is something to take back. met: what the party has met and the GM is not done with. place: where the party is. way: what there is to say or to ask of a journey; the same object for as long as it is the same. */
export interface Told { t: number; night: boolean; stamina: number | null; worn: boolean; long: string; undo: boolean; met: Met | null; place: string; way: Way | null; supplies?: Supplies }
/** offer: the last move of the token could be counted as a journey, by these means and at this pace. trip: how long it takes, or none where noWay says why it cannot be. leap: the party was there at once, and there is nothing to count. saves: a journey waits until these are rolled. note: why the last one stopped, what the weather cost it, and what the party runs out of. The last three are markup. */
export type Way = { offer: { means: Means; pace: number; trip: Trip | null; noWay: string; leap?: true } } | { saves: string } | { note: string };
/** A place the party knows: its name, its kind, and where its middle lies in the world. link: to Watabou's drawing of it. */
export interface Known { name: string; kind: string; x: number; z: number; link?: string }
export interface FlatMap extends LiveMap {
  told(): Told;
  /** The places the party has explored, settlements and dungeons by name and then regions. */
  places(): Known[];
  /** The party rests, or waits for so many hours. */
  rest(how: 'short' | 'long' | number): Promise<void>;
  /** The last move becomes a journey from where it began, and takes its time. rests: with a long rest whenever the party is worn out. */
  count(rests: boolean): Promise<void>;
  /** By what the party made that move, and at what pace. */
  choose(mode: string, pace: number): void;
  /** The saves are rolled, or the party rests in place of them, or stays where it is. */
  answer(said: 'on' | 'rest' | ''): void;
  /** The GM is done with what way tells: the move takes no time, or the note is read. */
  leave(): void;
  /** The GM has changed the supplies. Changes in a row are one step for Undo. */
  supply(s: Supplies): void;
  /** The dates are others now: what told one is told anew. */
  dated(): void;
  /** Takes back the last rest, change of the supplies, wait or journey, or the last time the party was moved. */
  undo(): void;
  /** What the buttons of an encounter do: it is rolled anew, what it broke off goes on, or the GM is done with it. */
  reroll(): Promise<void>; goOn(): Promise<void>; part(): void;
  /** Switches the weather on or off, for the sky and for the journeys made from now on. */
  weather(on: boolean): void;
  /** The party is followed elsewhere from now on: nothing is written here any more. */
  end(): void;
}

/** rules: by which the party rests, and by what means it travels. meets: when something is met, and on what it is rolled. changed: hears when a rest, a wait, a journey or Undo has changed what is told. fronts: the weather of such a journey at some hour, none while it is switched off. logs: what the party does is written down with its journey, for a travel log. offer: asks whether rests and failed saves go to the character sheets, when the party stops. almanac: the calendar that days are told by. */
export function flatMap(chart: Chart, journey: Journey, party: LiveMap['party'], rules: Rules, meets?: Pick<Encounters, 'checks' | 'roll'>, changed = () => {}, fronts: (S: State, t: number) => Front[] = () => [], logs = false, offer?: Offer, almanac?: Almanac): FlatMap {
  const L = latticeOf(chart), { neighbours } = L, all = charted(chart), lies = openIn(chart), hexes = new Map<string, Hex>(all.filter(h => lies(h.q, h.r)).map(h => [key(h.q, h.r), h])), region = new Map(chart.regions.flatMap(([name, of]) => of.map(i => [key(all[i].q, all[i].r), name] as const)));
  const { state, view } = journey.read(), S: State = state && Number.isInteger(state.q) ? state : setOut(homeOf(chart)), write = () => journey.write({ ...view, ...S });
  const look = (q: number, r: number) => { S.seen = [...new Set([...S.seen ?? [], key(q, r), ...neighbours(q, r).filter(n => lies(...n)).map(n => key(...n))])]; };
  // Water under a deep freeze is as good as land.
  const water = (q: number, r: number) => { const h = hexes.get(key(q, r)); return h?.t === 'water' && !h.molten; }, ice = iceOver(latticeOf(chart), t => fronts({ ...view, ...S }, t)), iced = (q: number, r: number) => water(q, r) && ice.holds(q, r, S.t), ground = () => iced(S.q, S.r) ? 'arctic' : kindOf(hexes.get(key(S.q, S.r)));
  const { placed } = S; if (placed) { delete S.placed; const ice = iced(S.q, S.r); if (ice) S.ice = true; else delete S.ice; if (!rules.free) S.mode = aboard(rules, S.mode, hexes.get(key(S.q, S.r))?.t === 'water' && !ice); } // moved while no map was there
  const able = () => meansOf(rules, S.mode, hexes.get(key(S.q, S.r))?.t === 'water' && !S.ice).id, by = able(), other = by !== S.mode; S.mode = by; // what it travelled by may have been taken off the list
  if (!S.seen?.length) look(S.q, S.r); if (!state || other || placed) write();

  // The party travels by the sums of the 3D map. T: the journey itself, or a copy of it to try a way out on.
  const pairs = pairsOf(chart.roads.map(road => road.map((i): Spot => [all[i].q, all[i].r]))), toll: Tally | undefined = offer && tally(offer, rules), country = (T: State, log?: Country['log'], toll?: Tally) => travels({ log, toll, almanac, S: T, rules, L: latticeOf(chart), hex: k => hexes.get(k), pairs, icy: (q, r, t = T.t) => water(q, r) && ice.holds(q, r, t), fronts: () => skyAt(T.t) });
  let skied = NaN, sky: Front[] = []; const skyAt = (t: number) => { if (t !== skied) { sky = fronts({ ...view, ...S }, t); skied = t; } return sky; };
  const log = logs ? recorder(S, (q, r) => { const h = hexes.get(key(q, r)); return h?.town ?? h?.danger ? [q, r, where(q, r), 1] : [q, r, iced(q, r) && !region.has(key(q, r)) ? 'Frozen water' : where(q, r)]; }, () => view.weather === false ? '' : own.skyHere()) : undefined, own = country(S, log, toll);
  /** The last move, until it is counted or something else happens. was: the step before it. */
  let moved: { was: string; to: Spot; mode: string } | null = null, route: Spot[] | null = null, way: Way | null = null, asked: ((said: 'on' | 'rest' | '') => void) | null = null; const forget = () => { moved = route = way = null; };
  // By what it went is a guess: as it travelled before, or as it does now, whichever can go all the way.
  function offered() {
    if (!moved || way) return; const { was, to } = moved, from = JSON.parse(was) as State;
    const by = (mode: string) => { const then = { ...S }; back(then, from); then.mode = mode; const land = country(then), leap = leaps(rules, land.means()); return { mode, land, leap, path: leap ? null : land.findRoute(to) }; }; let best = by(moved.mode || from.mode); if (!best.path && !best.leap && !moved.mode && S.mode !== from.mode) best = by(S.mode);
    const { mode, land, path, leap } = best; moved.mode = mode; route = path; way = { offer: { means: land.means(), pace: S.pace, trip: path && land.tripOf(path), noWay: path || leap ? '' : land.noWay(to), ...leap && { leap } } };
  }

  const hours = daylight(S.sky), dark = (t: number) => spanAt(t, hours).night, past: string[] = [], keep = () => past.push(JSON.stringify(stepOf(S))), wary = () => !!meets?.checks.on && !rules.free;
  const part = () => { if (S.met && !S.met.gone) S.met = { ...S.met, gone: true }; }, wrote = () => { write(); changed(); }; let busy = false, over = false;
  const meet = async (on: Onward | null) => { write(); const now = await rolled(); if (!over) { S.met = on ? { ...now, on } : now; log?.met(now); } }, rolled = async (): Promise<Met> => { const kind = ground(), night = dark(S.t), { t } = S; return { ...await meets.roll(kind, night), kind, night, at: [S.q, S.r], t }; };
  /** What the last step has brought the party to run out of. */
  const shortage = () => warning((JSON.parse(past.at(-1) ?? '{}') as State).supplies, S.supplies);
  /** How many steps there were when the GM last changed the supplies. */
  let stocked = 0;
  /** name: of a rest, or nothing for a wait. kind: what it is asked for as. */
  async function spend(goal: Walk, name = '', kind: 'short' | 'long' | '' = '') {
    if (busy || over) return; forget(); keep(); const { to, met, left } = stay(S, goal, wary() ? meets.checks : null, rules); part(); const from = S.t; toll?.spent(S, to, kind === 'short' && left < .01); consume(S, to.t); Object.assign(S, to); log?.rest(from, S.t, name, met);
    if (met) { busy = true; try { await meet(rest(left, kind === 'long')); } finally { busy = false; } } const short = shortage(); if (short) way = { note: short }; if (!over) wrote(); toll?.stopped(past.length); // it has rested, also where the map was closed meanwhile
  }
  /** The party goes this way, from where it is. All of it passes at once, but for the saves, which the GM has to answer. */
  async function travel(path: Spot[], rests: boolean) {
    busy = true; part(); const checks = () => wary() ? meets.checks : null;
    try {
      const end = await own.journey(path, rests, {
        gone: () => over, checks, meet, entered: () => look(S.q, S.r),
        async camp(goal, on) { const { to, met, left } = stay(S, goal, checks(), rules), from = S.t; toll?.spent(S, to); consume(S, to.t); Object.assign(S, to); log?.rest(from, S.t, rules.longName, met); if (met) await meet(on(left)); return met; },
        saves: n => new Promise(done => { way = { saves: savesTold(S, n, rules) }; asked = said => { asked = way = null; done(said); }; wrote(); }),
      });
      if (!end) return; const note = [end.halted && end.halted !== MET && `<strong>${end.halted}</strong>`, lateTold(end.delay), shortage()].filter(Boolean).join(' '); way = note ? { note } : null; // what it has met has a card of its own
    } finally { busy = false; toll?.stopped(past.length); } wrote();
  }
  const go = { short: () => spend(idled(S, rules.short, rules), rules.shortName, 'short'), long: () => spend(camped(S, rules), rules.longName, 'long') };

  const byName = (a: Known, b: Known) => a.name < b.name ? -1 : 1;
  const places = (): Known[] => {
    const seen = new Set(S.seen), sites = [...hexes].flatMap(([k, h]): Known[] => { const place = h.town ?? h.danger; if (!place || !seen.has(k)) return []; const [x, z] = L.hexCentre(h.q, h.r), kind = h.town?.type ?? 'dungeon'; return [{ name: place.name, kind: kind[0].toUpperCase() + kind.slice(1), x, z, ...place.link && { link: place.link } }]; });
    const lands = new Map<string, Spot[]>(); for (const k of seen) { const name = region.get(k), h = hexes.get(k); if (name && h) lands.set(name, [...lands.get(name) ?? [], [h.q, h.r]]); }
    return [...sites.sort(byName), ...[...lands].filter(([, of]) => of.length > 2).map(([name, of]): Known => { const [x, z] = middle(L, of); return { name, kind: 'Region', x, z }; }).sort(byName)]; // a region shows once three of its hexes do, as on the 3D map
  };
  const where = (q: number, r: number) => { const h = hexes.get(key(q, r)); if (!h) return ''; return (h?.town ?? h?.danger)?.name || region.get(key(q, r)) || (h.t === 'water' ? 'Open water' : 'Wild lands'); };

  /** The party is set down there, and no time goes by. What keeps it from that, if anything does. */
  function put(q: number, r: number) {
    const h = hexes.get(key(q, r)); if (!h) return lies(q, r) ? 'There is no land there.' : SHUT; if (q === S.q && r === S.r) return null; if (asked) return 'The party is worn out on its way. Say first whether it goes on.'; if (busy) return 'The party is at rest. Move it again in a moment.';
    forget(); keep(); if (!rules.free) moved = { was: past.at(-1), to: [q, r], mode: '' }; if (!rules.free) S.mode = aboard(rules, S.mode, h.t === 'water' && !iced(q, r)); part(); Object.assign(S, { q, r, ice: iced(q, r) || undefined }); log?.moved([q, r]); look(q, r); write(); return null;
  }

  return {
    party, at: () => [S.q, S.r], state: () => structuredClone({ ...view, ...S }), explored: () => [...S.seen].sort().join(' '), picture: async () => null, draw() {},
    water,
    where, places,
    go: put,
    told: () => { offered(); return { t: S.t, night: dark(S.t), stamina: rules.free || rules.tired === 'never' ? null : stamina(S, rules), worn: worn(S, rules), long: longTold(S, rules), undo: !!past.length, met: S.met && !S.met.gone && wary() ? S.met : null, place: iced(S.q, S.r) && !region.has(key(S.q, S.r)) ? 'Frozen water' : where(S.q, S.r), way, supplies: S.supplies }; },
    rest: how => typeof how === 'string' ? go[how]() : how > 0 ? spend(idled(S, how, rules)) : Promise.resolve(),
    supply(s) {
      if (busy || over) return; const n = past.length;
      // The last move can still be counted after this, from where it began. So the change is a step before it, and the move begins with the new supplies.
      if (moved) { if (stocked !== n - 1 || !stocked) past.splice(n - 1, 0, moved.was); past[past.length - 1] = moved.was = JSON.stringify({ ...JSON.parse(moved.was) as State, supplies: s }); stocked = past.length - 1; route = null; }
      else if (stocked !== n || !n) { keep(); stocked = past.length; }
      way = null; S.supplies = s; wrote();
    },
    dated() { if (way && 'offer' in way) way = null; changed(); },
    undo() { const step = past.length, o = !busy && !over && past.pop(); if (!o) return; stocked = 0; forget(); back(S, JSON.parse(o) as State); S.mode = able(); wrote(); toll?.undone(step); },
    async reroll() { const was = S.met; if (busy || over || !was) return; busy = true; try { const now = await rolled(); if (over) return; S.met = { ...now, t: was.t, ...was.on && { on: was.on } }; log?.again(S.met); } finally { busy = false; } wrote(); },
    async goOn() { const on = S.met?.on; if (!on || busy || over) return;
      if ('to' in on) { if (leaps(rules, own.means())) { const no = put(...on.to); if (no) way = { note: no }; wrote(); return; } const path = own.findRoute(on.to); forget(); if (path) { keep(); await travel(path, on.rests); return; } way = { note: own.noWay(on.to) }; part(); wrote(); return; }
      await ('long' in on ? go.long() : spend(idled(S, on.hours, rules))); },
    async count(rests) {
      offered(); if (!moved || !route || busy || over) return; const { was, mode } = moved, path = route; forget(); // its step is the last there is, and Undo takes back both at once
      back(S, JSON.parse(was) as State); S.mode = mode; await travel(path, rests);
    },
    choose(mode, pace) { if (!moved || busy || over) return; const m = choiceOf(rules, mode); if (!m) return; moved.mode = mode; if (m.paces) S.pace = pace; if (canGo(m, hexes.get(key(S.q, S.r)).t === 'water' && !S.ice)) S.mode = mode; way = null; wrote(); },
    answer(said) { asked?.(said); },
    leave() { if (asked) asked(''); else if (way || moved) { forget(); changed(); } },
    part() { if (over || !S.met || S.met.gone) return; part(); wrote(); },
    weather(on) { view.weather = on; delete S.weather; skied = NaN; ice.forget(); if (moved) way = null; wrote(); },
    end() { over = true; asked?.(''); },
  };
}
