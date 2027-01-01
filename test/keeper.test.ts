// Kept land must be the land it would have been, and so must what is made beside it. Here between the drawn maps; of a generated world in keeper-land.test.ts.
import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { dropTrip, logOf, trips } from '../src/generator/book';
import type { Title } from '../src/generator/book';
import { keeper } from '../src/generator/keeper';
import type { Log, Stored } from '../src/generator/keeper';
import type { PackedSheet, Spot } from '../src/generator/types';
import { ATLAS } from '../src/maps';
import { fingerprint, unpacked } from './fingerprint';
import golden from './golden.json';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 120_000 });
const who: Title = { world: 'w', party: '', name: 'W', land: 'v1' }, WILD = 424242, grown = golden.slice(1).map(g => g.x + ',' + g.y), drawn = golden[0].x + ',' + golden[0].y;
const quiet = { ask: () => {}, lost: () => {} }, book = () => logOf(who, ATLAS, WILD), only = ({ col, nrm, low, clusters, things }: typeof golden[0]) => ({ col, nrm, low, clusters, things });
/** A log in memory with the same sheets, to try things on. */
const copy = async (change: Partial<Log> = {}): Promise<Log & { cuts: number[] }> => { const log = await book(), cuts: number[] = []; return { keep: true, order: log.order, read: n => log.read(n), add: async () => {}, cut: async n => { cuts.push(n); }, decide: async () => {}, cuts, ...change }; };
const shown = new Map<string, PackedSheet>();

beforeAll(async () => {
  const ask = vi.fn(), k = keeper(ATLAS, WILD, [], book(), { ...quiet, ask }); // the first opening: the answer comes when two sheets are there already
  for (const [i, g] of golden.slice(0, 3).entries()) { await k.make(g.x, g.y, () => {}, g.at as Spot, g.at && (async () => {})); if (i === 1) { expect(ask).toHaveBeenCalledOnce(); expect(await trips()).toEqual([]); k.decide(true); } } await k.settled();
});

describe('kept land between drawn maps', () => {
  it('comes back as it was made, and the land beside it is the same as ever', async () => {
    const ask = vi.fn(), k = keeper(ATLAS, WILD, grown.slice(0, 2), book(), { ...quiet, ask }), tell = vi.fn();
    for (const g of golden.slice(0, 3)) { const s = await k.make(g.x, g.y, tell); shown.set(g.x + ',' + g.y, s); expect(await fingerprint(await unpacked(s))).toEqual(only(g)); expect(s.hexes.length).toBe(572); expect(s.own).toContain(s.H.buffer); } expect(tell).not.toHaveBeenCalled();
    const g = golden[3]; expect(await fingerprint(await k.make(g.x, g.y, tell))).toEqual(only(g)); expect(tell).toHaveBeenCalled(); await k.settled(); expect((await trips())[0].order).toEqual([drawn, ...grown]); expect(ask).not.toHaveBeenCalled();
  });
  it('is given again when it never reached the page', async () => { const k = keeper(ATLAS, WILD, grown, copy(), quiet), a = await k.make(golden[1].x, golden[1].y, () => {}), b = await k.make(golden[1].x, golden[1].y, () => {}); expect(b).not.toBe(a); expect(await fingerprint(await unpacked(b))).toEqual(only(golden[1])); });
  it('goes from where the journey has its sheets in another order', async () => {
    for (const [saved, cut] of [[[grown[1], grown[0], grown[2]], 1], [[grown[0], grown[2]], 2], [[], 1]] as [string[], number][]) { const log = await copy(), k = keeper(ATLAS, WILD, saved, Promise.resolve(log), quiet); await k.settled(); expect(log.cuts).toEqual([cut]); }
  });
  it('goes from the first sheet that is damaged, missing or of other land', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const spoil of [(s: Stored) => ({ ...s, body: s.body.slice(0, 5000, s.body.type) }), (s: Stored) => ({ ...s, plain: { ...s.plain, hexes: s.plain.hexes.map((h, i) => i ? h : { ...h, t: 'swamp' as const, q: h.q + 1 }) } }), (): Stored => { throw Error('missing'); }]) {
      const real = await book(), log = await copy({ read: async n => n === 1 ? spoil(await real.read(n)) : real.read(n) }), k = keeper(ATLAS, WILD, grown, Promise.resolve(log), quiet); await k.settled(); expect(log.cuts).toEqual([1]); expect((await k.make(golden[0].x, golden[0].y, () => {})).sites.length).toBe(shown.get(drawn).sites.length);
    } warn.mockRestore();
  });
});

describe('when nothing can be kept', () => {
  const first = golden[0], once = async (log: Log | null, lost = vi.fn()) => { const k = keeper(ATLAS, WILD, [], Promise.resolve(log), { ...quiet, lost }); const s = await k.make(first.x, first.y, () => {}, first.at as Spot, async () => {}); await k.settled(); return { s, lost }; };
  it('says so once there is no room, and the land is there all the same', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {}), { s, lost } = await once(await copy({ order: [], add: async () => { throw Object.assign(Error('full'), { name: 'QuotaExceededError' }); } })); expect(lost.mock.calls).toEqual([[true]]); expect(await fingerprint(s)).toEqual(only(first)); error.mockRestore();
  });
  it('writes nothing where that was not wanted', async () => { const add = vi.fn(), { lost } = await once(await copy({ keep: false, order: [], add })); expect(add).not.toHaveBeenCalled(); expect(lost).not.toHaveBeenCalled(); await dropTrip(); });
});
