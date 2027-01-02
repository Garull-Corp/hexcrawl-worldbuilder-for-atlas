// The hours go by on the map, watched or skipped, and either way the journey comes to the same.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POINTY, key } from '../src/generator/hex';
import type { Hex } from '../src/generator/types';
import { idled } from '../src/map/clock';
import { HOUR, LONGEST, Passing } from '../src/map/passing';
import { RULES } from '../src/map/rules';
import { MET, travels, type Guide } from '../src/map/travel';
import { ROUND, type Front } from '../src/map/weather';
import { setOut } from '../src/party/journey';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const screen = (calm = false) => { const light = vi.fn(); return { light, calm, later: (f: () => void, ms: number) => { const id = setTimeout(f, ms); return () => clearTimeout(id); }, onFrame: (f: (now: number) => void) => { setTimeout(() => f(performance.now()), 16); } }; };
/** How long something takes, in milliseconds. */
const timed = async (p: Promise<unknown> | null) => { const s = performance.now(); let end = -1; void p?.then(() => { end = performance.now() - s; }); await vi.runAllTimersAsync(); return end; };

describe('the hours', () => {
  it('go by at a quarter of a second each, and end at the last one', async () => { const s = screen(), each = vi.fn(), ms = await timed(new Passing(s).pass(8, 16, each)); expect(ms).toBeGreaterThanOrEqual(8 * HOUR); expect(ms).toBeLessThan(8 * HOUR + 40); expect(each).toHaveBeenLastCalledWith(1); expect(s.light).toHaveBeenLastCalledWith(16); });
  it('take no longer than the longest wait, and no shorter than the least', async () => { const p = new Passing(screen()); expect(await timed(p.pass(0, 240, undefined, { most: LONGEST }))).toBeLessThan(LONGEST + 40); expect(await timed(p.pass(0, 0, undefined, { least: 180 }))).toBeGreaterThanOrEqual(180); });
  it('pass at once where no movement is wanted', () => { const s = screen(true); expect(new Passing(s).pass(0, 240)).toBeNull(); expect(s.light).not.toHaveBeenCalled(); });
  it('end at once when skipped, once, and show nothing afterwards', async () => {
    const s = screen(), each = vi.fn(), p = new Passing(s), ms = timed(p.pass(0, 240, each)); setTimeout(() => p.skip(), 100); expect(await ms).toBe(100);
    expect(each.mock.calls.filter(([k]) => k === 1)).toHaveLength(1); expect(s.light).toHaveBeenLastCalledWith(240);
  });
  it('stay skipped until the next start', async () => { const p = new Passing(screen()); p.start(); p.skip(); expect(await timed(p.pass(0, 40))).toBeLessThan(60); expect(await timed(p.pass(40, 80))).toBeLessThan(60); p.start(); expect(await timed(p.pass(80, 88))).toBeGreaterThanOrEqual(8 * HOUR); });
  it('end in a window that draws nothing, watched or skipped', async () => { const p = new Passing({ ...screen(), onFrame() {} }); expect(await timed(p.pass(0, 4))).toBeGreaterThan(0); p.skip(); expect(await timed(p.pass(4, 8))).toBeGreaterThan(0); });
});

describe('a journey that is skipped', () => {
  const ROW = 12, hexes = new Map(Array.from({ length: ROW }, (_, q): [string, Hex] => [key(q, 0), { q, r: 0, t: q === 3 ? 'mountain' : 'plains' } as Hex]));
  const storm = (() => { const [x, z] = POINTY.hexCentre(7, 0); return { id: 'f', kin: 'f', kind: 'storm', x, z, r: 50, shape: ROUND, power: 1, vx: 0, vz: 0, wanders: false, seed: 0, cold: 0, dry: 0 } as Front; })();
  /** One journey along the row, skipped after so many milliseconds if at all. Gives all that is left of it, and how long it took to watch. */
  const go = async (skipAt: number | null, { rests = false, fronts = [] as Front[], met = false, again = true } = {}) => {
    const S = setOut([0, 0]), seen: string[] = [], saves: number[] = [], p = new Passing(screen());
    const way = travels({ S, rules: RULES, L: POINTY, hex: k => hexes.get(k), pairs: new Set(), icy: () => false, fronts: () => fronts });
    const guide: Guide = {
      gone: () => false, checks: () => met ? { on: true, by: 'hex', every: 4, chance: 100 } : null, entered() { seen.push(key(S.q, S.r)); }, meet: async () => {},
      async camp(goal) { await p.pass(S.t, goal.t, undefined, { most: LONGEST }); Object.assign(S, goal); return false; },
      leg: (_, to) => p.pass(S.t, to.t), async saves(n) { saves.push(n); p.start(); if (again && skipAt !== null) p.skip(); return 'on'; },
    };
    p.start(); const s = performance.now(); let ms = 0; if (skipAt !== null) setTimeout(() => p.skip(), skipAt);
    const run = way.journey(way.findRoute([ROW - 1, 0])!, rests, guide).then(end => { ms = performance.now() - s; return end; }); await vi.runAllTimersAsync(); const { wild: _w, sky: _s, ...rest } = S; return { end: await run, S: rest, seen, saves, ms };
  };
  it.each([['with saves', {}], ['with long rests', { rests: true }], ['into a storm', { rests: true, fronts: [storm] }], ['to an encounter', { met: true }]] as const)('%s, comes to the same as one that is watched', async (_, how) => {
    const { ms: long, ...watched } = await go(null, { ...how, fronts: 'fronts' in how ? [...how.fronts] : [] });
    for (const at of [0, 300]) { const { ms, ...skipped } = await go(at, { ...how, fronts: 'fronts' in how ? [...how.fronts] : [] }); expect(skipped).toEqual(watched); expect(ms).toBeLessThan(long); }
  });
  it('really meets all of that on the way', async () => {
    const saves = await go(0), storms = await go(0, { rests: true, fronts: [storm] }), met = await go(0, { met: true });
    expect(saves.saves.length).toBeGreaterThan(1); expect(saves.seen).toHaveLength(ROW - 1); expect(storms.end!.halted).toMatch(/storm/); expect(storms.S.q).toBeLessThan(ROW - 1); expect(met.end!.halted).toBe(MET); expect(met.S.q).toBe(1);
  });
  it('is watched again after the saves', async () => { const on = await go(0), off = await go(0, { again: false }); expect(off.ms).toBeGreaterThan(on.ms + 1000); expect(off.S).toEqual(on.S); });
  it('leaves a wait at its own hour', () => { expect(idled(setOut([0, 0]), 240, RULES).t).toBe(248); });
});
