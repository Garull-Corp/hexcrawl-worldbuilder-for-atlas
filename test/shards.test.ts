// Worlds of shards: what is open at first, which way more can be added, and that nothing that is there changes.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { overview } from '../src/azgaar/overview';
import { portrait } from '../src/azgaar/portrait';
import { chartOf, charted, chartedOpen, hexOn, homeOf, sheetsOf, type Chart } from '../src/generator/chart';
import { COLS, ROWS, key, latticeOf } from '../src/generator/hex';
import { DARK, LEAST, SHUT, WAYS, doors, openIn, openShard, shardsOf } from '../src/generator/shards';
import type { Spot } from '../src/generator/types';
import { RULES } from '../src/map/rules';
import { isCoast, sheetsIn, sheetsOpen } from '../src/map/rings';
import { flatMap } from '../src/obsidian/flat';
import { views } from '../src/party/journey';
import type { State } from '../src/party/journey';
import { world } from './sized';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
const SEEDS = ['1', '31', 'shard18'], all = SEEDS.flatMap(s => (['pointy', 'flat'] as const).map(t => [s, t] as const)), made = new Map<string, { chart: Chart; whole: Chart }>();
beforeAll(async () => { for (const s of SEEDS) { const { world: A, chart } = await world(s, 'large'), first = chartOf(A, 'pointy', 'large', true); made.set(s + 'pointy', { chart: first, whole: chart }); made.set(s + 'flat', { chart: chartOf(A, 'flat', 'large', first.open), whole: chartOf(A, 'flat', 'large') }); } });
const open = (C: Chart) => { const lies = openIn(C); return charted(C).filter(h => lies(h.q, h.r)); };
/** Opens every shard there is, each time the first way that is offered, or the last. */
const fill = (C: Chart, last = false) => { const out = [C]; for (let i = 0; i < 40; i++) { const ways = [...doors(C, homeOf(C)).keys()]; if (!ways.length) break; C = openShard(C, homeOf(C), ways.at(last ? -1 : 0)!)!; out.push(C); } return out; };

describe.each(all)('the shards of world %s with tops that are %s', (seed, tops) => {
  const get = () => made.get(seed + tops)!;
  it('are cut from the same world as a whole one', () => { const { chart, whole } = get(), { realms, open, home, ...rest } = chart, { home: _, ...other } = whole; expect(rest).toEqual(other); expect(whole.open).toBeUndefined(); expect(realms).toHaveLength(whole.ground.length); expect(open).toBeTruthy(); });
  it('begin with enough land, a city and dungeons around the home', () => {
    const { chart } = get(), hexes = open(chart), home = homeOf(chart); expect(openIn(chart)(...home)).toBe(true); expect(hexes.length).toBeLessThan(charted(chart).length);
    if (tops === 'flat') return; expect(hexes.filter(h => h.t !== 'water').length).toBeGreaterThanOrEqual(LEAST); expect(hexes.some(h => h.town?.type === 'city')).toBe(true); expect(chartedOpen(chart).dangers).toBeGreaterThanOrEqual(DARK);
  });
  it('can all be opened, one at a time, and never change or close what is there', () => {
    const { chart, whole } = get(), steps = fill(chart); expect(steps.length).toBeGreaterThan(2); expect(new Set(steps.at(-1)!.open)).toEqual(new Set(chart.realms)); expect(open(steps.at(-1)!)).toHaveLength(charted(whole).length);
    const land = new Map(charted(whole).map(h => [key(h.q, h.r), JSON.stringify(h)])); steps.forEach((C, i) => { const now = open(C); for (const h of now) expect(land.get(key(h.q, h.r))).toBe(JSON.stringify(h)); if (!i) return; const lies = openIn(C); expect(open(steps[i - 1]).every(h => lies(h.q, h.r))).toBe(true); expect(now.length).toBeGreaterThan(open(steps[i - 1]).length); });
  });
  it('end as the same land, in whatever order they are opened', () => { const a = fill(get().chart).at(-1)!, b = fill(get().chart, true).at(-1)!; expect([...a.open!].sort()).toEqual([...b.open!].sort()); expect(sheetsOf(a)).toEqual(sheetsOf(b)); });
  it('lie the way they are said to', () => {
    const { chart } = get(), L = latticeOf(chart), found = doors(chart, homeOf(chart)), lies = openIn(chart), mid = (hs: { q: number; r: number }[]) => [0, 1].map(k => hs.reduce((s, h) => s + L.toMap(...L.hexCentre(h.q, h.r))[k], 0) / hs.length); expect(found.size).toBeGreaterThan(0);
    for (const [way, realm] of found) { expect(chart.open).not.toContain(realm); expect(WAYS).toContain(way); const more = openIn(openShard(chart, homeOf(chart), way)!), a = WAYS.indexOf(way) * Math.PI / 4, from = mid(open(chart).filter(h => h.t !== 'water')), to = mid(charted(chart).filter(h => more(h.q, h.r) && !lies(h.q, h.r))); if (chart.open!.length === 1) expect((to[0] - from[0]) * Math.sin(a) - (to[1] - from[1]) * Math.cos(a)).toBeGreaterThan(0); }
  });
  it('have coasts that are matched to all the land beside them from the start', () => {
    const { chart } = get(), L = latticeOf(chart), lies = openIn(chart), want = sheetsOpen(L, lies), every = sheetsIn(L), at = (k: string) => k.split(',').map(Number); expect(want.length).toBeLessThan(every.length); expect(sheetsOpen(L, () => true)).toEqual(every);
    for (const h of open(chart)) expect(want).toContain(`${Math.floor(h.q / COLS)},${Math.floor(h.r / ROWS)}`);
    for (const k of want) { const [x, y] = at(k), holds = Array.from({ length: COLS * ROWS }, (_, i) => lies(x * COLS + i % COLS, y * ROWS + (i / COLS | 0))).some(Boolean); if (!holds || !isCoast(L, k)) continue; for (const o of every) { const [a, b] = at(o); if (!isCoast(L, o) && Math.abs(a - x) < 2 && Math.abs(b - y) < 2) expect(want).toContain(o); } }
  });
  it('let a party go no further, and show it nothing beyond', () => {
    const { chart } = get(), L = latticeOf(chart), lies = openIn(chart), box: { state: State | null } = { state: null }, journey = { read: () => ({ state: box.state && structuredClone(box.state), view: {} }), write: (S: State) => { views.set(S); box.state = structuredClone(S); } }, map = flatMap(chart, journey as never, null, RULES);
    const edge = open(chart).find(h => h.t !== 'water' && L.neighbours(h.q, h.r).some(([q, r]) => !lies(q, r) && charted(chart).some(o => o.q === q && o.r === r)))!, out = L.neighbours(edge.q, edge.r).find(([q, r]) => !lies(q, r)) as Spot;
    expect(map.go(edge.q, edge.r)).toBeNull(); expect(map.go(...out)).toBe(SHUT); expect(map.at()).toEqual([edge.q, edge.r]); expect(map.where(...out)).toBe(''); expect(box.state!.seen!.length).toBeGreaterThan(0); for (const k of box.state!.seen!) expect(lies(...k.split(',').map(Number) as Spot)).toBe(true);
  });
});

describe('a world with a shard open', () => {
  it('shows and counts only that before the journey', async () => {
    const { world: A, chart: whole } = await world('1', 'large'), { chart } = made.get('1pointy')!, lies = openIn(chart), hex = hexOn(chart), on = (x: number, y: number) => lies(...hex(x, y)), part = overview(A, chart, on), full = overview(A, whole);
    expect(part.realms.length).toBe(chart.open!.length); expect(part.realms.length).toBeLessThan(full.realms.length); expect(part.towns).toBeLessThan(full.towns); expect(part.capitals.every(c => full.capitals.some(o => o.name === c.name))).toBe(true);
    const P = portrait(A, 90, 60, on); let paper = 0; for (let i = 0; i < P.length; i += 4) if (P[i] === 247 && P[i + 1] === 244 && P[i + 2] === 235) paper++; expect(paper).toBeGreaterThan(90 * 60 / 3); expect(paper).toBeLessThan(90 * 60);
  });
  it('gives the GM a button until all is open, and a whole world none', () => {
    const { chart, whole } = made.get('1pointy')!, done = fill(chart).at(-1)!; expect(shardsOf(undefined, () => {})).toBeUndefined(); expect(shardsOf(whole, () => {})).toBeUndefined(); expect(shardsOf(done, () => {})).toBeUndefined();
    let got: Chart | null = null; const s = shardsOf(chart, c => { got = c; })!, ways = s.ways(homeOf(chart)); expect(ways.length).toBeGreaterThan(0); s.add(homeOf(chart), ways[0]); expect(got!.open).toHaveLength(chart.open!.length + 1); got = null; s.add(homeOf(chart), WAYS.find(w => !ways.includes(w)) ?? 'north'); if (ways.length < 8) expect(got).toBeNull();
  });
});
