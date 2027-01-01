// A generated world while only its flat map is on screen. It answers whatever is asked of the 3D map (LiveMap), but from the chart and the journey alone, so that a token can be moved on the flat map,
// by the GM or by a player online, without any 3D land in the background. Time goes by on it when the party rests or waits, with the same sums as on the 3D map; a token that is moved takes none.
import { charted, homeOf, type Chart } from '../generator/chart';
import { key, latticeOf } from '../generator/hex';
import { SHUT, openIn } from '../generator/shards';
import type { Hex } from '../generator/types';
import { kindOf } from '../generator/world';
import type { LiveMap } from '../map/bridge';
import { footing, iceOver } from '../map/omen';
import type { Front } from '../map/weather';
import { camped, daylight, idled, longTold, spanAt, stamina, worn, type Walk } from '../map/clock';
import { aboard, canGo, meansOf } from '../map/rules';
import type { Rules } from '../map/rules';
import { rest, stay } from '../party/encounters';
import type { Encounters, Met } from '../party/encounters';
import { back, setOut, stepOf } from '../party/journey';
import type { Journey, State } from '../party/journey';

/** What the GM's bar shows. stamina: none where nobody tires. long: what a long rest would take. undo: there is something to take back. met: what the party has met and the GM is not done with; where it stopped a journey there is nothing to go on with here. */
export interface Told { t: number; night: boolean; stamina: number | null; worn: boolean; long: string; undo: boolean; met: Met | null }
export interface FlatMap extends LiveMap {
  told(): Told;
  /** The party rests, or waits for so many hours. */
  rest(how: 'short' | 'long' | number): Promise<void>;
  /** Takes back the last rest or wait, or the last time the party was moved. */
  undo(): void;
  /** What the buttons of an encounter do: it is rolled anew, the rest it broke off goes on, or the GM is done with it. */
  reroll(): Promise<void>; goOn(): Promise<void>; part(): void;
  /** The party is followed elsewhere from now on: nothing is written here any more. */
  end(): void;
}

/** rules: by which the party rests, and by what means it travels. meets: when something is met, and on what it is rolled. changed: hears when a rest, a wait or Undo has changed the journey. fronts: the weather of such a journey at some hour, none while it is switched off. */
export function flatMap(chart: Chart, journey: Journey, party: LiveMap['party'], rules: Rules, meets?: Pick<Encounters, 'checks' | 'roll'>, changed = () => {}, fronts: (S: State, t: number) => Front[] = () => []): FlatMap {
  const { neighbours } = latticeOf(chart), all = charted(chart), lies = openIn(chart), hexes = new Map<string, Hex>(all.filter(h => lies(h.q, h.r)).map(h => [key(h.q, h.r), h])), region = new Map(chart.regions.flatMap(([name, of]) => of.map(i => [key(all[i].q, all[i].r), name] as const)));
  const { state, view } = journey.read(), S: State = state && Number.isInteger(state.q) ? state : setOut(homeOf(chart)), write = () => journey.write({ ...view, ...S });
  const look = (q: number, r: number) => { S.seen = [...new Set([...S.seen ?? [], key(q, r), ...neighbours(q, r).filter(n => lies(...n)).map(n => key(...n))])]; };
  // Water under a deep freeze is as good as land.
  const water = (q: number, r: number) => { const h = hexes.get(key(q, r)); return h?.t === 'water' && !h.molten; }, ice = iceOver(latticeOf(chart), t => fronts({ ...view, ...S }, t)), iced = (q: number, r: number) => water(q, r) && ice.holds(q, r, S.t), ground = () => iced(S.q, S.r) ? 'arctic' : kindOf(hexes.get(key(S.q, S.r)));
  const able = () => meansOf(rules, S.mode, hexes.get(key(S.q, S.r))?.t === 'water' && !S.ice).id, by = able(), other = by !== S.mode; S.mode = by; // what it travelled by may have been taken off the list
  if (!S.seen?.length) look(S.q, S.r); if (!state || other) write();

  const hours = daylight(S.sky), dark = (t: number) => spanAt(t, hours).night, past: string[] = [], keep = () => past.push(JSON.stringify(stepOf(S))), wary = () => !!meets?.checks.on && !rules.free;
  const part = () => { if (S.met && !S.met.gone) S.met = { ...S.met, gone: true }; }, wrote = () => { write(); changed(); }; let busy = false, over = false;
  const rolled = async (): Promise<Met> => { const kind = ground(), night = dark(S.t), { t } = S; return { ...await meets.roll(kind, night), kind, night, at: [S.q, S.r], t }; };
  async function spend(goal: Walk, long: boolean) {
    if (busy || over) return; keep(); const { to, met, left } = stay(S, goal, wary() ? meets.checks : null, rules); part(); Object.assign(S, to);
    if (met) { write(); busy = true; try { const now = await rolled(), on = rest(left, long); if (over) return; S.met = on ? { ...now, on } : now; } finally { busy = false; } } wrote();
  }
  const go = { short: () => spend(idled(S, rules.short, rules), false), long: () => spend(camped(S, rules), true) };
  let from: Met | undefined, shown: Met | null = null; const card = () => { if (S.met !== from) { from = S.met; if (from?.on && 'to' in from.on) { const { on: _, ...met } = from; shown = met; } else shown = from ?? null; } return shown && !shown.gone && wary() ? shown : null; };

  return {
    party, at: () => [S.q, S.r], state: () => structuredClone({ ...view, ...S }), explored: () => [...S.seen].sort().join(' '), picture: async () => null, draw() {},
    water,
    where(q, r) { const h = hexes.get(key(q, r)); if (!h) return ''; return (h?.town ?? h?.danger)?.name || region.get(key(q, r)) || (h.t === 'water' ? 'Open water' : 'Wild lands'); },
    go(q, r) {
      const h = hexes.get(key(q, r)); if (!h) return lies(q, r) ? 'There is no land there.' : SHUT; if (q === S.q && r === S.r) return null; if (busy) return 'The party is at rest. Move it again in a moment.';
      keep(); if (!rules.free) S.mode = aboard(rules, S.mode, h.t === 'water' && !iced(q, r)); part(); Object.assign(S, { q, r, ice: iced(q, r) || undefined }); look(q, r); write(); return null;
    },
    told: () => ({ t: S.t, night: dark(S.t), stamina: rules.free || rules.tired === 'never' ? null : stamina(S, rules), worn: worn(S, rules), long: longTold(S, rules), undo: !!past.length, met: card() }),
    rest: how => typeof how === 'string' ? go[how]() : how > 0 ? spend(idled(S, how, rules), false) : Promise.resolve(),
    undo() { const o = !busy && !over && past.pop(); if (!o) return; back(S, JSON.parse(o) as State); S.mode = able(); wrote(); },
    async reroll() { const was = S.met; if (busy || over || !was) return; busy = true; try { const now = await rolled(); if (over) return; S.met = { ...now, t: was.t, ...was.on && { on: was.on } }; } finally { busy = false; } wrote(); },
    async goOn() { const on = S.met?.on; if (!on || 'to' in on) return; await ('long' in on ? go.long() : spend(idled(S, on.hours, rules), false)); },
    part() { if (over || !S.met || S.met.gone) return; part(); wrote(); },
    end() { over = true; },
  };
}
