// The places that were added to open in 3D: each a file in the plugin's folder, known by its world and its link.
import { beforeEach, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { AddedPlaces, spaceOf } from '../src/obsidian/added';
import type { Town } from '../src/generator/types';

const said = vi.hoisted(() => [] as string[]);
vi.mock('obsidian', () => ({ Modal: class {}, Setting: class {}, ButtonComponent: class {}, Notice: class { constructor(t: string) { said.push(t); } }, normalizePath: (p: string) => p }));
vi.mock('../src/generator/settle-worker?worker', () => ({ default: class {} }));

const town = (name: string, maker = 'city') => ({ name, type: 'town', info: '', link: `https://watabou.github.io/${maker}-generator/?seed=1&name=${name}` }) as Town;
let files: Map<string, string>, full: boolean, on: string; beforeEach(() => { files = new Map(); full = false; on = '7'; said.length = 0; });
const open = async () => {
  const adapter = { exists: async (p: string) => p.endsWith('/places') || files.has(p), mkdir: async () => {}, read: async (p: string) => { if (!files.has(p)) throw Error('no such file'); return files.get(p); }, write: async (p: string, t: string) => { files.set(p, t); if (full) throw Error('the disk is full'); }, remove: async (p: string) => { files.delete(p); } };
  const all = new AddedPlaces({ app: { vault: { adapter, configDir: '.obsidian' } }, manifest: { id: 'x', dir: '.obsidian/plugins/x' } } as unknown as Plugin, () => on); await all.load(); return all;
};

it('keeps a place for the next start, in its own world only', async () => {
  const t = town('Mill'), one = await open(); expect(one.city(t)).toBeUndefined(); expect(one.adds(t)).toBeTypeOf('function'); await one.keep(t, 'city', '{"name":"Mill"}', 15);
  const two = await open(); expect(await two.city(t)()).toEqual({ name: 'Mill' }); expect(two.village(t)).toBeUndefined(); expect(two.adds(t)).toBeUndefined(); expect(two.list()).toMatchObject([{ name: 'Mill', world: '7', bytes: 15 }]);
  on = '8'; expect(two.city(t)).toBeUndefined(); expect(two.adds(t)).toBeTypeOf('function'); expect([...files.keys()].every(p => p.startsWith('.obsidian/plugins/x/places/'))).toBe(true);
});
it('offers nothing where no generator of Watabou drew the place', async () => { const all = await open(); expect(all.adds({ name: 'X', type: 'town', info: '' })).toBeUndefined(); expect(all.adds({ ...town('X'), link: 'https://example.com/' })).toBeUndefined(); });
it('removes one, or all of a world, files and all', async () => {
  const all = await open(); await all.keep(town('A'), 'city', '{}', 2); await all.keep(town('B', 'village'), 'village', '{}', 2); on = '8'; await all.keep(town('C'), 'city', '{}', 2); expect(files.size).toBe(4);
  await all.remove(all.list()[0].id); expect(all.list().map(p => p.name)).toEqual(['B', 'C']); await all.forget('7'); expect((await open()).list().map(p => p.name)).toEqual(['C']); expect(files.size).toBe(2);
});
it('leaves nothing behind when it cannot be saved', async () => { const all = await open(); full = true; await expect(all.keep(town('A'), 'city', '{}', 2)).rejects.toThrow(/full/); expect(all.list()).toEqual([]); expect(files.size).toBe(0); });
it('says so when a file is gone, and can take it in again', async () => {
  const all = await open(), t = town('A'); await all.keep(t, 'city', '{}', 2); files.delete([...files.keys()].find(p => !p.endsWith('list.json'))); await expect(all.city(t)()).rejects.toThrow(); expect(said[0]).toMatch(/A is missing/); expect(all.adds(t)).toBeTypeOf('function');
});
it('tells space as people do', () => { expect([300, 168335, 1234567].map(spaceOf)).toEqual(['1 KB', '168 KB', '1.2 MB']); });
