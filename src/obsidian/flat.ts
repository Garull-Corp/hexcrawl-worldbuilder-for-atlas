// A generated world while only its flat map is on screen. It answers whatever is asked of the 3D map (LiveMap), but from the chart and the journey alone, so that a token can be moved on the flat map,
// by the GM or by a player online, without any 3D land in the background.
import { charted, homeOf, type Chart } from '../generator/chart';
import { key, neighbours } from '../generator/hex';
import type { Hex } from '../generator/types';
import type { LiveMap } from '../map/bridge';
import { aboard, setOut } from '../party/journey';
import type { Journey, State } from '../party/journey';

/** free: the party travels by no rules. */
export function flatMap(chart: Chart, journey: Journey, party: LiveMap['party'], free: boolean): LiveMap {
  const all = charted(chart), hexes = new Map<string, Hex>(all.map(h => [key(h.q, h.r), h])), region = new Map(chart.regions.flatMap(([name, of]) => of.map(i => [key(all[i].q, all[i].r), name] as const)));
  const { state, view } = journey.read(), S: State = state && Number.isInteger(state.q) ? state : setOut(homeOf(chart)), write = () => journey.write({ ...view, ...S });
  const look = (q: number, r: number) => { S.seen = [...new Set([...S.seen ?? [], key(q, r), ...neighbours(q, r).map(n => key(...n))])]; };
  if (!S.seen?.length) look(S.q, S.r); if (!state) write();
  return {
    party, at: () => [S.q, S.r], state: () => structuredClone(S), explored: () => [...S.seen].sort().join(' '), picture: async () => null, draw() {},
    where(q, r) { const h = hexes.get(key(q, r)); return (h?.town ?? h?.danger)?.name || region.get(key(q, r)) || (!h ? '' : h.t === 'water' ? 'Open water' : 'Wild lands'); },
    go(q, r) {
      const h = hexes.get(key(q, r)); if (!h) return 'There is no land there.'; if (q === S.q && r === S.r) return null;
      if (!free) S.mode = aboard(S.mode, h.t === 'water'); if (S.met && !S.met.gone) S.met = { ...S.met, gone: true }; Object.assign(S, { q, r }); look(q, r); write(); return null;
    },
  };
}
