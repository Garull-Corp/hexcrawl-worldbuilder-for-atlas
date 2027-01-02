// The quickest way is found as it always was: by the search there was before, which looked through its whole list for the nearest hex, kept here to compare with.
import { describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { charted, sheetsOf } from '../src/generator/chart';
import { FLATTOP, POINTY, key, rng } from '../src/generator/hex';
import type { Lattice } from '../src/generator/hex';
import type { Hex, Spot } from '../src/generator/types';
import { queue } from '../src/map/queue';
import { RULES, hoursInto, overland, type Means, type Rules } from '../src/map/rules';
import { pairsOf, travels, type Country } from '../src/map/travel';
import { setOut, type State } from '../src/party/journey';

vi.setConfig({ testTimeout: 60_000 });
/** The search as it was until 0.3.1. */
function before({ S, rules, L, hex, pairs, icy }: Country, to: Spot): Spot[] | null {
  const { means, wet, bestOn, groundIn } = travels({ S, rules, L, hex, pairs, icy, fronts: () => [] }), at = (q: number, r: number) => hex(key(q, r));
  const byRoad = (a: Spot, b: Spot) => !rules.free && overland(means()) && pairs.has(key(...a) + '|' + key(...b));
  const fairHours = (a: Spot, b: Spot): number => { const h = at(...b); return hoursInto(rules, means(), S.pace, wet(...a), { wet: wet(...b), molten: !!h.molten, best: bestOn(groundIn(h)), road: byRoad(a, b) }); };
  const from: Spot = [S.q, S.r], goal = key(...to), cost = new Map([[key(...from), 0]]), prev = new Map<string, Spot>(), open: [number, Spot][] = [[0, from]];
  while (open.length) {
    let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
    const [c, h] = open.splice(m, 1)[0], k = key(...h); if (k === goal) break; if (c > cost.get(k)) continue;
    if (!rules.free && means().where === 'water' && c > 0 && !wet(...h)) continue;
    for (const n of L.neighbours(...h)) { if (!at(...n)) continue; const d = c + fairHours(h, n) + (byRoad(h, n) ? 1e-4 : 2e-4), j = key(...n); if (d < (cost.get(j) ?? Infinity)) { cost.set(j, d); prev.set(j, h); open.push([d, n]); } }
  }
  if (!cost.has(goal)) return null;
  const path = [to]; while (key(...path[0]) !== key(...from)) path.unshift(prev.get(key(...path[0])));
  return path.length > 1 ? path : null;
}
const both: Means = { ...RULES.means[0], id: 'both', where: 'both' }, WAYS: Rules = { ...RULES, means: [...RULES.means, both] };

describe('the queue', () => {
  it('gives the least first, and the first of equals', () => {
    const rand = rng(5), q = queue<number>(), all = Array.from({ length: 500 }, (_, what) => ({ weight: Math.floor(rand() * 20), what })); for (const { weight, what } of all) q.add(weight, what);
    const out: number[] = []; for (let on = q.next(); on; on = q.next()) out.push(on.what); expect(out).toEqual([...all].sort((a, b) => a.weight - b.weight || a.what - b.what).map(a => a.what));
  });
});

describe('the quickest way', () => {
  const compare = (C: Country, goals: Spot[], name: string) => { const { findRoute } = travels(C); let found = 0; for (const to of goals) { const way = findRoute(to); expect(way, `${name} to ${to}`).toEqual(before(C, to)); if (way) found++; } return found; };
  /** Patches of land where many ways take as long as each other, with roads and holes in the map. */
  const patch = (L: Lattice, seed: number) => {
    const rand = rng(seed), kinds = ['plains', 'plains', 'plains', 'forest-dark', 'mountain', 'swamp', 'water', 'water'] as const, hexes = new Map<string, Hex>(), N = 14;
    for (let q = 0; q < N; q++) for (let r = 0; r < N; r++) if (rand() > .04 || !q && !r) { const t = kinds[Math.floor(rand() * kinds.length)]; hexes.set(key(q, r), { q, r, t, molten: t !== 'water' && rand() < .03 || undefined } as Hex); }
    const roads = Array.from({ length: 5 }, () => { const road: Spot[] = [[Math.floor(rand() * N), Math.floor(rand() * N)]]; for (let i = 0; i < 12; i++) road.push(L.neighbours(...road.at(-1))[Math.floor(rand() * 6)]); return road; });
    return { hexes, pairs: pairsOf(roads), ice: new Set([...hexes].filter(([, h]) => h.t === 'water' && rand() < .5).map(([k]) => k)) };
  };
  it.each([['pointy', POINTY], ['flat', FLATTOP]] as const)('is the same over %s hexes, by every means, pace and rule for roads', (_, L) => {
    let found = 0;
    for (let seed = 1; seed <= 3; seed++) { const { hexes, pairs, ice } = patch(L, seed), goals = Array.from({ length: 20 }, (_, i): Spot => [i * 7 % 15, i * 4 % 15]); // some of them off the map
      for (const { id } of WAYS.means) for (const pace of [0, 1, 2]) for (const frozen of [false, true]) for (const roads of ['fast', 'clear', 'none'] as const) for (const free of pace === 1 && roads === 'fast' ? [false, true] : [false]) {
        const S: State = { ...setOut([0, 0]), mode: id, pace }; found += compare({ S, rules: { ...WAYS, roads, free }, L, hex: k => hexes.get(k), pairs, icy: (q, r) => frozen && ice.has(key(q, r)), fronts: () => [] }, goals, `${id} ${pace} ${frozen ? 'ice ' : ''}${roads}${free ? ' free' : ''}`); } }
    expect(found).toBeGreaterThan(1000);
  });
  it('is the same over a whole continent', async () => {
    const { chart } = await makeWorld('1'), sheets = sheetsOf(chart), home = charted(chart)[chart.home], hexes = new Map(sheets.flatMap(s => s.plan.hexes).map(h => [key(h.q, h.r), h])), pairs = pairsOf(sheets.flatMap(s => s.plan.roadPaths)), goals = [...hexes.values()].filter((_, i) => i % 307 === 0).map((h): Spot => [h.q, h.r]);
    for (const { id } of RULES.means) expect(compare({ S: { ...setOut([home.q, home.r]), mode: id }, rules: RULES, L: POINTY, hex: k => hexes.get(k), pairs, icy: (q, r) => hexes.get(key(q, r))?.t === 'water' && (q + r) % 5 < 2, fronts: () => [] }, goals, id)).toBeGreaterThan(id === 'ship' ? -1 : 5);
  });
});
