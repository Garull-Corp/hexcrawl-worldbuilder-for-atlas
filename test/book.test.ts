// Where kept land lies: what is written, what is thrown away, and what two open maps do to each other. The land itself is in keeper.test.ts.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { dropTrip, dropWorld, keepTrip, logOf, markOf, sizeOf, toldOf, trips, worldKey } from '../src/generator/book';
import type { Title } from '../src/generator/book';
import type { Stored } from '../src/generator/keeper';
import type { MapSheet } from '../src/generator/types';
import { files, fingerprint } from '../tools/land.mjs';
import { readFileSync } from 'node:fs';

const maps = [{ name: 'Sagria', seed: 5, at: [0, 0], plan: { hexes: [1, 2] } }] as unknown as MapSheet[], who: Title = { world: '5', party: 'p1', name: 'Sagria, The Crew', land: 'v1' };
const sheet = (sx: number, sy: number, bytes = 10) => ({ plain: { sx, sy }, gaps: {}, body: new Blob(['x']), sharp: [new Blob(['a']), new Blob(['b'])], bytes }) as unknown as Stored;
const begun = async (of = who, wild = 7, n = 2) => { const log = await logOf(of, maps, wild); await log.decide(true); for (let i = 0; i < n; i++) await log.add(i, sheet(i, 0)); return log; };
beforeEach(() => dropTrip());

describe('kept land', () => {
  it('is nobody\'s until somebody has said so', async () => {
    const log = await logOf(who, maps, 7); expect(log.keep).toBeUndefined(); expect(await trips()).toEqual([]); await expect(log.add(0, sheet(0, 0))).rejects.toMatchObject({ name: 'Gone' });
    await log.decide(false); expect((await logOf(who, maps, 7)).keep).toBe(false); expect(toldOf((await trips())[0])).toBe('Not kept');
  });
  it('comes back in its order, with its size', async () => {
    await begun(); const log = await logOf(who, maps, 7); expect(log.keep).toBe(true); expect(log.order).toEqual(['0,0', '1,0']); expect((await log.read(1)).plain.sx).toBe(1); expect((await trips())[0]).toMatchObject({ name: 'Sagria, The Crew', bytes: 20 });
    await log.cut(1); expect((await logOf(who, maps, 7)).order).toEqual(['0,0']); expect((await trips())[0].bytes).toBe(10); await expect(log.read(1)).rejects.toMatchObject({ name: 'Gone' });
  });
  it('goes with another version of the generator or other maps, and nobody is asked again', async () => {
    await begun(); const other = [{ ...maps[0], plan: { hexes: [1, 3] } }] as unknown as MapSheet[];
    for (const now of [maps, other]) { const log = await logOf({ ...who, land: 'v2' }, now, 7); expect(log.order).toEqual([]); expect(log.keep).toBe(true); await expect(log.read(0)).rejects.toThrow(); await log.add(0, sheet(0, 0)); }
  });
  it('stays when the world is only called something else', async () => { await begun(); expect((await logOf({ ...who, name: 'Cuthia' }, [{ ...maps[0], name: 'Cuthia' }], 7)).order.length).toBe(2); expect((await trips())[0].name).toBe('Cuthia'); });
  it('is not begun anew when the answer is written twice, by the page and by the worker', async () => { const log = await begun(); await log.decide(true); expect((await logOf(who, maps, 7)).order.length).toBe(2); });
  it('belongs to one journey', async () => { await begun(); expect((await logOf({ ...who, party: 'p2' }, maps, 7)).keep).toBeUndefined(); expect((await logOf(who, maps, 8)).keep).toBeUndefined(); });
  it('is written by one map at a time, and by none once it was removed', async () => {
    const a = await begun(), b = await logOf(who, maps, 7); await b.add(2, sheet(2, 0)); await expect(a.add(2, sheet(3, 0))).rejects.toMatchObject({ name: 'Gone' }); expect((await logOf(who, maps, 7)).order).toEqual(['0,0', '1,0', '2,0']);
    await dropTrip('5:7:p1'); await expect(b.add(3, sheet(3, 0))).rejects.toMatchObject({ name: 'Gone' }); expect(await trips()).toEqual([]);
  });
  it('goes with its world, and no other does', async () => { await begun(); await begun({ ...who, world: '5-flat' }); await begun({ ...who, world: '55' }); await dropWorld('5'); expect((await trips()).map(t => t.id).sort()).toEqual(['5-flat:7:p1', '55:7:p1']); });
  it('can be wanted after all', async () => { await (await logOf(who, maps, 7)).decide(false); await keepTrip('5:7:p1'); const log = await logOf(who, maps, 7); expect(log.keep).toBe(true); await log.add(0, sheet(0, 0)); expect(toldOf((await trips())[0])).toMatch(/^1 MB, last opened /); });
});

it('knows what land is made from', () => {
  const mark = markOf(maps, 7, 'v1'); expect(markOf(structuredClone(maps), 7, 'v1')).toBe(mark); expect(new Set([mark, markOf(maps, 8, 'v1'), markOf(maps, 7, 'v2'), markOf([...maps, maps[0]], 7, 'v1')]).size).toBe(4);
  expect([worldKey({ seed: 5 }), worldKey({ seed: 5, tops: 'flat' })]).toEqual(['5', '5-flat']); expect([sizeOf(4e5), sizeOf(312.4e6), sizeOf(1.26e9)]).toEqual(['1 MB', '312 MB', '1.3 GB']);
});
it('is another version when any file of the generator changes, but not by its line endings', () => {
  const was = fingerprint(), names = files().map(f => f.pathname.split('/').pop()); for (const f of ['terrain.ts', 'world.ts', 'objects.ts', 'pack.ts', 'canyons.ts', 'hex.ts', 'styles.json']) expect(names).toContain(f);
  for (const f of files()) expect(fingerprint(g => readFileSync(g, 'utf8') + (g.href === f.href ? '//' : ''))).not.toBe(was); expect(fingerprint(g => readFileSync(g, 'utf8').replace(/\r?\n/g, '\r\n'))).toBe(was);
});
