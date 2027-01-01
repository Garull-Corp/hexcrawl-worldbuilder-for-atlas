// Land is grown again each time a map opens. It must come back as it was charted, wherever the party stands by then.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POINTY, key, sheetOf } from '../src/generator/hex';
import { growSheet, newWorld } from '../src/generator/world';
import { Charting } from '../src/map/charting';
import { ATLAS } from '../src/maps';
import { partyOf, setOut, stepOf } from '../src/party/journey';

const wait = () => new Promise(r => setTimeout(r));
/** A queue whose sheets take a moment each, what it made and what it said. Those in bad fail as often as they stand there. */
function charting(saved: string[], there: string[] = [], bad: string[] = []) {
  const made: string[] = [...there], said: string[] = []; let now = 0, most = 0;
  const c = new Charting(saved, {
    charted: k => made.includes(k), after: k => { said.push(k); }, failed: k => { said.push(k + ' failed'); },
    async chart(k) { most = Math.max(most, ++now); await wait(); now--; const i = bad.indexOf(k); if (i >= 0) { bad.splice(i, 1); throw Error('no memory'); } made.push(k); },
  });
  return { c, made, said, most: () => most };
}
const scout = (q: number, r: number) => [[6, 0], [-6, 0], [0, 6], [0, -6], [6, 6], [-6, 6], [6, -6], [-6, -6]].map(([a, b]) => sheetOf(q + a, r + b)).filter(k => POINTY.limit(...k)).map(k => k.join());

describe('charting', () => {
  it('begins with the saved land, in its order, whatever the party looks at first', async () => {
    const { c, made } = charting(['-1,0', '-1,-1', '0,-1'], ['0,0']); for (const k of ['0,-1', '-1,0', '1,0']) c.ask(k); expect(made).toEqual(['0,0']); await c.run(); expect(made).toEqual(['0,0', '-1,0', '-1,-1', '0,-1', '1,0']);
  });
  it('makes one sheet at a time, each once, however often it is started', async () => {
    const { c, made, most } = charting(['1,0', '2,0', '3,0']); const all = [c.run(), c.run()]; c.ask('2,0'); c.ask('4,0'); await Promise.all(all); expect(made).toEqual(['1,0', '2,0', '3,0', '4,0']); expect(most()).toBe(1);
  });
  it('goes on by itself when something is asked for later', async () => { const { c, made } = charting([]); await c.run(); c.ask('1,0'); await wait(); await wait(); expect(made).toEqual(['1,0']); expect(c.jobs).toEqual([]); });
  it('brings the same land back after a reload', async () => {
    const saved = ['-1,0', '-1,-1', '0,-1'], grow = async (order: (made: Charting) => void, first: string[]) => {
      const W = newWorld(ATLAS, 80190), land = new Map<string, string>(), done = new Set<string>();
      const add = (k: string) => { const [x, y] = k.split(',').map(Number), p = W.plan(x, y) || growSheet(x, y, W); W.learn(p); done.add(k); for (const h of p.hexes) land.set(key(h.q, h.r), h.t); };
      add('0,0'); const c = new Charting(first, { charted: k => done.has(k), chart: async k => add(k), after() {}, failed() {} }); order(c); await c.run(); return land;
    };
    const was = await grow(c => saved.forEach(k => c.ask(k)), []), now = await grow(c => scout(2, 3).forEach(k => c.ask(k)), saved), other = await grow(c => scout(2, 3).forEach(k => c.ask(k)), []);
    const changed = (a: Map<string, string>) => [...was].filter(([k, t]) => a.get(k) !== t).length; expect(changed(now)).toBe(0); expect(changed(other)).toBeGreaterThan(0); // the order does matter
  });
});

describe('a sheet that fails', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); }); afterEach(() => { vi.restoreAllMocks(); });
  it('keeps its place, and nothing is made ahead of it', async () => {
    const { c, made, said } = charting(['1,0', '2,0', '3,0'], [], ['2,0']); await c.run(); expect(c.stuck).toBe(true); expect(made).toEqual(['1,0']); expect(said).toEqual(['1,0', '2,0 failed']); expect(c.jobs).toEqual(['2,0', '3,0']);
    c.ask('4,0'); c.ask('2,0'); await c.run(); await wait(); expect(made).toEqual(['1,0']); expect(c.jobs).toEqual(['2,0', '3,0', '4,0']);
  });
  it('is made when it is tried again, and then the rest in its order', async () => {
    const { c, made, said, most } = charting(['1,0', '2,0', '3,0'], [], ['2,0', '2,0']); await c.run(); await c.retry(); expect(c.stuck).toBe(true); expect(made).toEqual(['1,0']);
    await Promise.all([c.retry(), c.retry()]); expect(c.stuck).toBe(false); expect(made).toEqual(['1,0', '2,0', '3,0']); expect(said).toEqual(['1,0', '2,0 failed', '2,0 failed', '2,0', '3,0']); expect(c.jobs).toEqual([]); expect(most()).toBe(1);
  });
  it('is not one that was made but could not be shown', async () => {
    const made: string[] = [], c = new Charting(['1,0', '2,0'], { charted: k => made.includes(k), chart: async k => { made.push(k); }, after() { throw Error('no label'); }, failed() {} }); await c.run(); expect(made).toEqual(['1,0', '2,0']); expect(c.stuck).toBe(false);
  });
});

describe('a new journey', () => {
  it('hides what is unexplored, and one that shows it goes on showing it', () => { const S = setOut([3, 4]); expect(S.fog).toBe(true); expect(partyOf({ ...S, fog: false }).fog).toBe(false); });
});

describe('undo', () => {
  it('takes back the journey, and leaves the settings alone', () => {
    const S = { q: 1, r: 2, t: 9, walked: 1, rested: 8, pushed: 0, still: 9, miles: 3, mode: 'foot', seen: ['1,2'], pace: 2, crew: false, fog: true, sheets: ['1,0'], wild: 7, sky: 9, v: 3, grid: false, weather: true };
    expect(stepOf(S)).toEqual({ q: 1, r: 2, t: 9, walked: 1, rested: 8, pushed: 0, still: 9, miles: 3, mode: 'foot', seen: ['1,2'] });
  });
});
