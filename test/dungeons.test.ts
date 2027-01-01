// The dungeons that Atlas's generator makes: offered beside Watabou's map, made once, and known again by their world and their place.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Plugin, TFile } from 'obsidian';
import { delves, delvesTold, watabou } from '../src/map/dungeons';
import type { Dungeons } from '../src/map/dungeons';
import { siteCard } from '../src/obsidian/clockbar';
import { AtlasDungeons } from '../src/obsidian/dungeons';
import type { Delved, Host } from '../src/obsidian/dungeons';

const mock = vi.hoisted(() => ({ said: [] as string[], TFile: class { extension: string; constructor(public path: string) { this.extension = path.replace(/^.*\./, ''); } } }));
vi.mock('obsidian', () => ({ TFile: mock.TFile, Notice: class { constructor(t: string) { mock.said.push(t); } }, Component: class {}, MarkdownRenderer: {}, Modal: class {}, normalizePath: (p: string) => p }));

const tomb = { name: 'Silent Tomb', link: 'https://watabou.github.io/one-page-dungeon/?seed=7&name=Silent%20Tomb&from=perilous' };
const atlas = (made = false, ready = true): Dungeons => ({ ready, made: () => made, open: async () => {} });

describe('the choice', () => {
  it('offers both, and neither takes the other away', () => { for (const made of [false, true]) { const text = delves(tomb, atlas(made)); expect(text).toContain(`${made ? 'Open' : 'Make'} Atlas dungeon`); expect(text).toContain("Open Watabou's map"); expect(delvesTold(tomb, atlas(made))).toContain('another dungeon'); } });
  it('is Watabou alone on the website and without Atlas', () => { for (const none of [undefined, atlas(true, false)]) { expect(delves(tomb, none)).not.toContain('Atlas'); expect(delves(tomb, none)).toContain('one-page-dungeon'); expect(delvesTold(tomb, none)).toBe('Its dungeon map is ready to open.'); } });
  it('is Atlas alone for a dungeon without a drawing, and links nowhere else', () => { const d = { name: 'X', link: 'javascript:alert(1)' }; expect(watabou(d)).toBe(''); expect(delves(d, atlas())).not.toContain('<a'); expect(delves(d)).toBe(''); });
  it('has a card on the 2D map, but not an empty one', () => { expect(siteCard({ ...tomb, name: '<b>' }, atlas())).not.toContain('<h2><b>'); expect(siteCard(tomb, atlas())).toContain('id="delve"'); expect(siteCard({ name: 'X' })).toBe(''); });
});

describe('a scene from the generator', () => {
  type Heard = (...a: unknown[]) => void; let on: Record<string, Set<Heard>>, files: Map<string, string>, all: Delved, world: string, shown: [string, string?][], backs: boolean[], asked: { id: number; name: string; collectionId: string }[], store: ReturnType<typeof digs>, host: Host & { digs: unknown };
  const tell = (name: string, ...a: unknown[]) => { for (const f of [...on[name] ?? []]) f(...a); };
  function digs() {
    const heard = new Set<() => void>(), s = { dungeonGenerator: null as { id: number } | null, openDungeonGenerator: ((of: typeof asked[0]) => { asked.push(of); set(of); }) as ((of: typeof asked[0]) => void) | undefined }, set = (g: { id: number } | null) => { s.dungeonGenerator = g; for (const f of [...heard]) f(); };
    return { getState: () => s, set, heard, subscribe: (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; } };
  }
  const write = (path: string, text = '{"state":{}}') => { files.set(path, text); tell('create', new mock.TFile(path)); }, tick = () => new Promise(r => setTimeout(r, 0));
  const plugin = () => { const events = { on: (n: string, f: Heard) => { (on[n] ??= new Set()).add(f); return [n, f] as const; }, offref: ([n, f]: readonly [string, Heard]) => { on[n].delete(f); } };
    return { registerEvent() {}, app: { workspace: events, vault: { ...events, getFileByPath: (p: string) => files.has(p) ? new mock.TFile(p) : null, read: async (f: TFile) => files.get(f.path) } } } as unknown as Plugin; };
  const open = () => new AtlasDungeons(plugin(), all, () => world, host, () => {});
  beforeEach(() => {
    on = {}; files = new Map(); all = {}; world = '5'; shown = []; backs = []; asked = []; mock.said.length = 0; store = digs();
    host = { ready: true, digs: store, collection: async () => 'mine', clear: async () => store, back: s => { backs.push(s); }, visit: async (f, level) => { shown.push([f.path, level]); } };
  });

  it('is made under the dungeon\'s name, opened, and opened again the next time', async () => {
    const d = open(); expect(d.made(tomb)).toBe(false); const job = d.open(tomb); await tick(); expect(asked).toMatchObject([{ name: 'Silent Tomb', collectionId: 'mine' }]); expect(asked[0].id).toBeLessThan(0);
    write('a/Silent Tomb.webp'); write('a/Silent Tomb.atlasmap'); expect(shown).toEqual([]); store.set(null); await job; expect(shown).toEqual([['a/Silent Tomb.atlasmap', undefined]]); expect(backs).toEqual([true]); expect(d.made(tomb)).toBe(true);
    await open().open(tomb); expect(asked).toHaveLength(1); expect(shown).toHaveLength(2); expect(store.heard.size).toBe(0); expect(on.create.size + on['layout-change'].size).toBe(0);
  });
  it('opens on the floor one enters by', async () => { const job = open().open(tomb); await tick(); write('Silent Tomb.atlasmap', JSON.stringify({ state: { levels: [{ id: 'deep', elevation: { bottom: -10 } }, { id: 'in', elevation: { bottom: 0 } }] } })); store.set(null); await job; expect(shown).toEqual([['Silent Tomb.atlasmap', 'in']]); });
  it('is nothing when the GM closes the generator, or goes on with another', async () => { const d = open(); for (const next of [null, { id: 3 }]) { const job = d.open(tomb); await tick(); store.set(next); write('Late.atlasmap'); await job; } expect(all).toEqual({}); expect(shown).toEqual([]); expect(backs).toEqual([false, false]); });
  it('is nothing when Atlas\'s view is closed', async () => { const job = open().open(tomb); await tick(); host = Object.assign(host, { digs: null }); tell('layout-change'); await job; expect(all).toEqual({}); });
  it('is told apart from one that came by sync, and may have a name of the GM\'s', async () => {
    const d = open(); let job = d.open(tomb); await tick(); write('Silent Tomb 2.atlasmap'); write('Other.atlasmap'); store.set(null); await job; expect(Object.values(all)).toEqual(['Silent Tomb 2.atlasmap']);
    world = '6'; job = d.open(tomb); await tick(); write('Mine.atlasmap'); store.set(null); await job; expect(all[`6/${tomb.link}`]).toBe('Mine.atlasmap');
  });
  it('is known after it was renamed, made anew after it was deleted, and belongs to one world', async () => {
    all[`5/${tomb.link}`] = 'a.atlasmap'; files.set('b.atlasmap', ''); const d = open(); tell('rename', { path: 'b.atlasmap' }, 'a.atlasmap'); expect(d.made(tomb)).toBe(true); world = '6'; expect(d.made(tomb)).toBe(false); world = '5';
    tell('delete', { path: 'b.atlasmap' }); expect(all).toEqual({}); Object.assign(all, { '5/x': 'x', '55/x': 'y' }); d.forget('5'); expect(all).toEqual({ '55/x': 'y' });
  });
  it('is not offered where Atlas is off or has no generator', async () => {
    const d = open(); expect(d.ready).toBe(true); store.getState().openDungeonGenerator = undefined; expect(d.ready).toBe(false); await d.open(tomb); expect(mock.said[0]).toMatch(/no dungeon generator/); expect(backs).toEqual([false]); host = Object.assign(host, { digs: null }); expect(d.ready).toBe(true); host = Object.assign(host, { ready: false }); expect(d.ready).toBe(false);
  });
  it('says so when something fails, and lets the GM try again', async () => { const d = open(); host.clear = () => Promise.reject(Error('no view')); await d.open(tomb); expect(mock.said[0]).toContain('no view'); expect(backs).toEqual([false]); host.clear = async () => store; const job = d.open(tomb); await tick(); expect(asked).toHaveLength(1); store.set(null); await job; });
});
