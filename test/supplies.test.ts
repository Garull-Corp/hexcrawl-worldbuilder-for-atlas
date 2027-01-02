// What the party eats and drinks: the sums, the warnings, and that both maps' journeys and Undo go by them.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { charted } from '../src/generator/chart';
import type { Chart } from '../src/generator/chart';
import { POINTY, key, latticeOf } from '../src/generator/hex';
import type { Hex, Spot } from '../src/generator/types';
import { flatMap } from '../src/map/flatmap';
import { LEAP, RULES, SLOW, type Rules } from '../src/map/rules';
import { travels } from '../src/map/travel';
import { back, partyOf, setOut, stepOf, type State } from '../src/party/journey';
import { afresh } from '../src/party/roster';
import { after, begun, consume, daysTold, lacking, least, mouthsOf, nights, typed, warning, withA, type Supplies } from '../src/party/supplies';

vi.mock('obsidian', () => ({}));
vi.setConfig({ testTimeout: 15_000, hookTimeout: 30_000 });
const has = (food: number, water = food, mouths = 4): Supplies => ({ on: true, food, water, mouths });

describe('the sums', () => {
  it('take a day’s worth at each midnight, however the hours are cut up', () => {
    expect(nights(8, 23.9)).toBe(0); expect(nights(8, 24)).toBe(1); expect(nights(24, 47)).toBe(0); expect(nights(8, 80)).toBe(3); expect(after(has(20), 8, 80)).toEqual(has(8));
    const S = { t: 8, supplies: has(40) }; for (let i = 0; i < 216; i++) { const to = S.t + 1 / 3; consume(S, to); S.t = to; } expect(S.t).toBeCloseTo(80); expect(S.supplies).toEqual(has(28)); // a midnight a hair before 24:00 counts once
  });
  it('never go below nothing, and leave alone what is not counted', () => { expect(after(has(3, 10), 8, 32)).toEqual(has(0, 6)); const off = { ...has(5), on: false }; expect(after(off, 8, 999)).toBe(off); expect(after(undefined, 8, 999)).toBeUndefined(); });
  it('know who is to be fed', () => {
    const party = (...counts: number[]) => ({ followed: () => ({ members: counts.map(count => ({ count })) }) }) as any; expect(mouthsOf(party(1, 1, 3))).toBe(5); expect(mouthsOf(party())).toBe(4); expect(mouthsOf()).toBe(4); expect(mouthsOf({ followed: () => null })).toBe(4);
    expect(begun(undefined, 5)).toEqual(has(0, 0, 5)); expect(begun({ ...has(7), on: false }, 9)).toEqual(has(7));
  });
  it('read a number, or how much more or less', () => { expect(['12', '+7', '-3', '− 3', '1,5', ' .5 '].map(s => typed(s, 10))).toEqual([12, 17, 7, 7, 1.5, .5]); for (const s of ['', 'x', '+', '1e5', '--3', '2+2']) expect(typed(s, 10), s).toBeNull(); });
  it('keep within reason', () => { expect(withA(has(5), 'food', -3).food).toBe(0); expect(withA(has(5), 'water', 1e9).water).toBe(99_999); expect(withA(has(5), 'mouths', 0).mouths).toBe(1); expect(withA(has(5), 'mouths', 2.4).mouths).toBe(2); expect(withA(has(5), 'food', .1 + .2).food).toBe(.3); });
});

describe('what the GM is told', () => {
  it('is only what has become worse', () => {
    expect(warning(has(20), has(8))).toBe(''); expect(warning(has(8), has(4, 8))).toBe('Food is left for one more day.'); expect(warning(has(8), has(8, 2))).toBe('Water is left for less than a day.'); expect(warning(has(4), has(0))).toBe('Food and water have run out.');
    expect(warning(has(9, 5), has(4, 0))).toBe('Water has run out. Food is left for one more day.'); expect(warning(has(0), has(0))).toBe(''); expect(warning(has(4), has(4))).toBe(''); expect(warning(has(4), { ...has(0), on: false })).toBe(''); expect(warning(undefined, undefined)).toBe('');
  });
  it('names the first day there is not enough for everybody', () => { expect(lacking(has(8), 8, 56)).toBe(''); expect(lacking(has(8), 8, 80)).toBe('Not enough food and water from day 3 on.'); expect(lacking(has(7, 12), 8, 80)).toBe('Not enough food from day 2 on.'); expect(lacking(has(4, 0), 8, 80)).toBe('Not enough food from day 2 on, and not enough water from day 1 on.'); expect(lacking(has(0), 8, 20)).toBe(''); });
  it('tells a day and a half from one day', () => { expect([0, .5, 1, 1.5, 2, 7.25].map(daysTold)).toEqual(['none left', 'less than a day', '1 day', '1.5 days', '2 days', '7.2 days']); });
  it('is as bad as the worse of the two', () => { expect(least(has(20, 4))).toEqual({ days: 1, want: 1 }); expect(least(has(20, 0))).toEqual({ days: 0, want: 2 }); expect(least(has(20))).toEqual({ days: 5, want: 0 }); });
});

describe('a journey', () => {
  it('keeps them, and Undo takes them back, also to when there were none', () => {
    const S: State = { ...setOut([0, 0]), supplies: has(9) }, was = stepOf(S); expect(partyOf(S).supplies).toEqual(has(9)); S.supplies = has(1); back(S, was); expect(S.supplies).toEqual(has(9)); back(S, stepOf(setOut([0, 0]))); expect(S.supplies).toBeUndefined();
    expect(partyOf(afresh({ ...S, supplies: has(9) }, [3, 4]))).not.toHaveProperty('supplies');
  });
  const land = (S: Partial<State>, rules: Partial<Rules> = {}) => { const all = { ...setOut([0, 0]), ...S }, hexes = new Map(Array.from({ length: 14 }, (_, q): [string, Hex] => [key(q, 0), { q, r: 0, t: 'plains' } as Hex])), way = travels({ S: all, rules: { ...RULES, ...rules }, L: POINTY, hex: k => hexes.get(k), pairs: new Set(), icy: () => false, fronts: () => [] }); return { S: all, way, path: way.findRoute([13, 0])! }; };
  it('says before it begins that they will not last, and stops for nothing', async () => {
    const a = land({ mode: SLOW.id, supplies: has(3, 20) }), trip = a.way.tripOf(a.path); expect(trip).toMatchObject({ soon: 'Arrive on day 2<br>Supplies will not last' }); expect(trip.more).toContain('Not enough food from day 1 on.');
    expect(await a.way.journey(a.path, false, { gone: () => false, checks: () => null, entered() {}, camp: async () => false, meet: async () => {}, saves: async () => 'on' })).toEqual({ halted: '', delay: 0 }); expect(a.S).toMatchObject({ q: 13, t: 34, supplies: has(0, 16) });
    const b = land({ mode: SLOW.id, supplies: has(4) }); expect(b.way.tripOf(b.path).soon).toBe('Arrive on day 2'); const c = land({ supplies: has(0) }, { free: true }); expect(c.way.tripOf(c.path).soon).toBe('No time goes by');
  });
});

describe('the flat map', () => {
  let chart: Chart, first: State, far: Spot;
  const open = (more: Partial<State> = {}, meets?: any) => { const box = { state: { ...first, ...more } }; return { box, map: flatMap(chart, { read: () => structuredClone({ state: box.state, view: {} }), write: s => { box.state = structuredClone(s); } }, null, RULES, meets) }; };
  beforeAll(async () => {
    ({ chart } = await makeWorld('1')); const hexes = charted(chart), home = hexes[chart.home], L = latticeOf(chart); first = { ...setOut([home.q, home.r]), sky: 7, wild: 7 };
    far = hexes.filter(h => h.t !== 'water' && L.apart([h.q, h.r], [home.q, home.r]) === 9).map((h): Spot => [h.q, h.r]).find(at => { const { map } = open(); map.go(...at); const { way } = map.told(); return way && 'offer' in way && way.offer.trip; })!;
  });
  it('uses them up in waits and rests, says so once, and gives them back', async () => {
    const { map, box } = open({ supplies: has(12) }); await map.rest(24); expect(box.state.supplies).toEqual(has(8)); expect(map.told().way).toBeNull(); await map.rest('long'); expect(box.state).toMatchObject({ t: 56, supplies: has(4) }); expect(map.told().way).toEqual({ note: 'Food and water are left for one more day.' });
    await map.rest(24); expect(box.state.supplies).toEqual(has(0)); expect(map.told().way).toEqual({ note: 'Food and water have run out.' }); await map.rest(24); expect(map.told().way).toBeNull();
    for (let i = 0; i < 4; i++) map.undo(); expect(box.state).toMatchObject({ t: 8, supplies: has(12) });
  });
  it('takes only the hours that went by before something was met', async () => { const { map, box } = open({ supplies: has(12) }, { checks: { on: true, by: 'watch', every: .5, chance: 100 }, roll: async () => ({ text: 'Wolves' }) }); await map.rest(48); expect(box.state.t).toBeLessThan(24); expect(box.state.supplies).toEqual(has(12)); });
  it('makes one step of changes in a row, and not of those before and after something else', async () => {
    const { map, box } = open(); map.supply(has(1)); map.supply(has(2)); map.supply(has(30)); await map.rest(24); map.supply(has(50)); map.undo(); expect(box.state.supplies).toEqual(has(26)); map.undo(); expect(box.state.supplies).toEqual(has(30)); map.undo(); expect(box.state.supplies).toBeUndefined(); expect(map.told().undo).toBe(false);
    await map.rest(1); map.supply(has(5)); map.undo(); expect(box.state.t).toBe(9); expect(box.state.supplies).toBeUndefined(); map.undo(); expect(box.state.t).toBe(8); // after Undo a change is a step of its own again
  });
  it('can still count the last move after they were changed, with the new ones', async () => {
    const { map, box } = open({ supplies: has(0) }), offer = () => { const { way } = map.told(); if (!way || !('offer' in way)) throw Error('no offer'); return way.offer; };
    map.go(...far); expect(offer().trip!.more).toContain('Not enough'); map.supply(has(10)); map.supply(has(400)); expect(offer().trip!.more).not.toContain('Not enough'); await map.count(true);
    const days = Math.floor(box.state.t / 24); expect(days).toBeGreaterThan(0); expect(box.state.supplies).toEqual(has(400 - 4 * days)); expect([box.state.q, box.state.r]).toEqual(far);
    map.undo(); expect(box.state).toMatchObject({ q: first.q, t: 8, supplies: has(400) }); map.undo(); expect(box.state.supplies).toEqual(has(0)); expect(map.told().undo).toBe(false);
  });
  it('takes nothing for a move, nor by Free at Fast', () => { const { map, box } = open({ supplies: has(5), mode: LEAP.id }); map.go(...far); expect(box.state).toMatchObject({ t: 8, supplies: has(5) }); });
});
