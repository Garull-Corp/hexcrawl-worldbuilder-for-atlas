// Each first map is a world of its own, and every party has one place and one journey in each. The plugin is the real one; Obsidian and the map on screen are stood in for.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FLATTOP, POINTY } from '../src/generator/hex';
import HexcrawlPlugin from '../src/obsidian/plugin';
import type { State } from '../src/party/journey';

const screen = vi.hoisted(() => ({ options: null as any, sides: null as any, flat: null as any }));
vi.mock('obsidian', () => {
  class Plugin { manifest = { id: 'hexcrawl', dir: 'hexcrawl' }; constructor(public app: any, public disk: any) {} async loadData() { return structuredClone(this.disk); } async saveData(d: any) { this.disk = structuredClone(d); } register() {} registerEvent() {} registerView() {} addSettingTab() {} addRibbonIcon() {} addCommand() {} }
  class Part {} return { Plugin, WorkspaceLeaf: Part, ItemView: Part, Modal: Part, PluginSettingTab: Part, AbstractInputSuggest: Part, TFolder: Part, Setting: Part, ButtonComponent: Part, Notice: Part, TFile: class { extension = 'md'; basename: string; constructor(public path: string) { this.basename = path.replace(/^.*\/|\.md$/g, ''); } }, normalizePath: (p: string) => p, requireApiVersion: () => true };
});
vi.mock('../src/obsidian/obsidian.css', () => ({}));
vi.mock('../src/map/sides', () => ({ mountSides: (_: unknown, made: any) => { screen.sides = made; return { view: null as unknown, again() {}, dispose() {} }; } }));
vi.mock('../src/map/viewer', () => ({ mountFlat: (_: unknown, chart: any, options: any) => { screen.flat = { chart, ...options }; return { eye: () => ({ x: 1, y: 2, z: 1 }), heed() {}, dispose() {} }; } }));
vi.mock('../src/index', () => ({ mountHexcrawl: (_: unknown, __: unknown, options: any) => { screen.options = options; return { dispose() { options.bridge.gone(); } }; } }));

const A = { name: 'A', seed: 1 }, B = { name: 'B', seed: 2 }, FORMER = { name: 'Bano Fjord', seed: 1122190369 }, pass = (ms = 2000) => vi.advanceTimersByTimeAsync(ms);
const walked = (q: number, r: number, wild = 77): State => ({ q, r, t: 30, miles: 12, mode: 'foot', pace: 1, seen: [`${q},${r}`], sheets: ['1,0'], wild, sky: 5, v: 3 } as State);

/** What Obsidian keeps on this device for the vault. */
const device = new Map<string, unknown>();
/** The notes of a vault, by name, and what its plugin had saved. begin: Obsidian starts, with whatever was written last. */
async function vaultOf(notes: Record<string, Record<string, any>>, saved: any) {
  const { TFile } = await import('obsidian'), files = Object.keys(notes).map(n => new (TFile as any)(`parties/${n}.md`)); let on: Record<string, ((f?: any) => void)[]> = {};
  const hear = (what: string, f: () => void) => { (on[what] ??= []).push(f); }, app = { loadLocalStorage: (k: string): unknown => device.get(k) ?? null, saveLocalStorage: (k: string, v: unknown) => { device.set(k, v); },
    vault: { configDir: '.obsidian', adapter: { exists: async () => false }, on: hear, getMarkdownFiles: () => files, getFileByPath: (p: string) => files.find(f => f.path === p) ?? null }, workspace: { on: hear, onLayoutReady: (f: () => void) => f(), getLeavesOfType: (): unknown[] => [] }, plugins: { plugins: {} },
    metadataCache: { on: hear, getFileCache: (f: any) => ({ frontmatter: notes[f.basename] }) }, fileManager: { processFrontMatter: async (f: any, change: (p: any) => void) => { change(notes[f.basename]); on.changed.forEach(h => h(f)); } },
  };
  let plugin: any, map: any;
  const v = {
    begin: async (disk = plugin.disk) => { on = {}; plugin = new (HexcrawlPlugin as any)(app, disk); await plugin.onload(); on.resolved.forEach(f => f()); await pass(); },
    /** The map comes up, as it does when its tab is opened. */
    open: () => { map = plugin.mount({}, plugin.atlas.bridge('tab')); return screen.options.bridge.roster as import('../src/party/roster').Roster; },
    /** Another world, as from the window with the maps. */
    go: async (...maps: any[]) => { map?.dispose(); map = null; plugin.turn({ name: '', maps }); await pass(); },
    write: async (name: string, hex: unknown) => { notes[name].hex = hex; on.changed.forEach(f => f(files.find(f => f.basename === name))); await pass(); },
    /** The plugin's data as it is on the disk. */
    get disk() { return plugin.disk; }, get plugin() { return plugin; },
  };
  await v.begin({ rules: {}, maps: [JSON.stringify(A)], ...saved }); return v;
}
const gulls = (hex: unknown = '1503') => ({ id: 'g', side: 'players', hex }), wolves = (hex: unknown = '0405') => ({ id: 'w', side: 'monsters', hex });
const spot = (r: import('../src/party/roster').Roster, id: string) => r.parties().find(p => p.id === id)!.at;

beforeEach(() => {
  vi.useFakeTimers(); vi.stubGlobal('window', globalThis);
  device.clear();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('a party begins anew in another world, and finds its journey again when it comes back', async () => {
  const notes: any = { Gulls: gulls() }, v = await vaultOf(notes, {}); let r = v.open(); r.follow('g', walked(15, 3)); await pass(); expect(notes.Gulls).toMatchObject({ hex: '1503', miles: 12 });
  await v.go(B, A); expect(notes.Gulls.hex).toBe(''); expect(notes.Gulls).not.toHaveProperty('miles'); expect(notes.Gulls).not.toHaveProperty('day');
  r = v.open(); expect(r.followed()?.id).toBe('g'); expect(r.journey().read().state).toBeNull(); r.journey().write(walked(2, 9, 88)); await pass(); expect(notes.Gulls).toMatchObject({ hex: '0209', miles: 12 });
  await v.go(A, B); r = v.open(); expect(r.journey().read().state).toEqual(walked(15, 3)); expect(notes.Gulls.hex).toBe('1503');
  await v.go(B, A); expect(v.open().journey().read().state).toEqual(walked(2, 9, 88)); expect(notes.Gulls.hex).toBe('0209');
});
it('what was saved before there were game systems is D&D 2024, in miles and in the folder there always was', async () => {
  const { plugin } = await vaultOf({ Gulls: gulls() }, { rules: { hex: 3, daily: false, roads: false } }); expect(plugin.rules).toMatchObject({ hex: 3, gap: 0, roads: 'none', check: 'Constitution save' }); expect(plugin).toMatchObject({ unit: 'mi', folder: 'parties', custom: undefined });
});
it('nonsense for the unit and the folder is as if nothing was saved', async () => { const { plugin } = await vaultOf({ Gulls: gulls() }, { unit: 'leagues', folder: '//' }); expect(plugin).toMatchObject({ unit: 'mi', folder: 'parties' }); });
it('a map that is still closing writes into the world it was drawn from', async () => {
  const v = await vaultOf({ Gulls: gulls() }, {}), r = v.open(); r.follow('g', walked(15, 3)); const old = r.journey(); await v.go(B); old.write(walked(16, 3)); await pass();
  expect(v.open().journey().read().state).toBeNull(); await v.go(A); expect(v.open().journey().read().state).toEqual(walked(16, 3));
});
it('monsters are off the map in a world they were never in, and keep a place in each', async () => {
  const notes: any = { Wolves: wolves() }, v = await vaultOf(notes, {}); await v.go(B); expect(spot(v.open(), 'w')).toBeNull(); expect(notes.Wolves.hex).toBe('');
  await v.write('Wolves', '0101'); expect(spot(v.open(), 'w')).toEqual([1, 1]); await v.go(A); expect(spot(v.open(), 'w')).toEqual([4, 5]); expect(notes.Wolves.hex).toBe('0405');
  await v.write('Wolves', ''); expect(spot(v.open(), 'w')).toBeNull(); await v.go(B); expect(spot(v.open(), 'w')).toEqual([1, 1]);
});
it('what the GM wrote into the note of a party that never travelled is left alone', async () => { const notes: any = { Wolves: { ...wolves(), pace: 'slow', day: 'any' } }, v = await vaultOf(notes, {}); await v.go(B); expect(notes.Wolves).toMatchObject({ hex: '', pace: 'slow', day: 'any' }); });
it('the first map may be moved and others added without another world coming of it', async () => {
  const notes: any = { Gulls: gulls() }, v = await vaultOf(notes, {}); v.open().follow('g', walked(15, 3)); await v.go({ ...A, at: [1, 0] }, B); expect(v.open().journey().read().state).toEqual(walked(15, 3)); expect(notes.Gulls.hex).toBe('1503');
});
it('a hex still in the note from the other world is not taken for one the GM wrote', async () => {
  const notes: any = { Gulls: gulls(), Wolves: wolves() }, v = await vaultOf(notes, {}); v.open().follow('g', walked(15, 3)); await pass();
  v.plugin.turn({ name: '', maps: [B] }); await pass(350); expect(notes.Wolves.hex).toBe('0405'); const { disk } = v; vi.clearAllTimers(); // switched off when the world was saved and the notes not yet
  await v.begin(disk); expect(notes.Wolves.hex).toBe(''); expect(notes.Gulls.hex).toBe(''); expect(spot(v.open(), 'w')).toBeNull(); expect(v.open().journey().read().state).toBeNull();
});
it('a hex written for the party before it has set out in this world is where it sets out', async () => {
  const v = await vaultOf({ Gulls: gulls() }, {}); v.open().follow('g', walked(15, 3)); await v.go(B); await v.write('Gulls', '-0412'); const s = v.open().journey().read().state!;
  expect(s).toMatchObject({ q: -4, r: 12, t: 8, rested: 8, seen: [], sheets: ['-1,0'], v: 3 }); expect(s.wild).toBeGreaterThan(0); expect(s.sky).toBeGreaterThan(0);
});

const old = (state: State | null, noted: string, name: string) => ({ path: `parties/${name}.md`, noted, state });
it('journeys saved before go to the world with the same land, or else to the one there is', async () => {
  const notes: any = { Gulls: gulls('1503'), Terns: { id: 't', side: 'players', hex: '0707' }, Wolves: wolves() };
  const v = await vaultOf(notes, { maps: [JSON.stringify(B)], following: 't', journeys: { 1: walked(1, 1, 77), 2: walked(2, 2, 88) }, parties: { g: old(walked(15, 3, 77), '1503', 'Gulls'), t: old(walked(7, 7, 99), '0707', 'Terns'), w: old(null, '0405', 'Wolves') } });
  const r = v.open(); expect(spot(r, 'g')).toBeNull(); expect(r.journey().read().state).toEqual(walked(7, 7, 99)); expect(spot(r, 'w')).toEqual([4, 5]); expect(notes.Terns.hex).toBe('0707');
  await v.go(A); expect(spot(v.open(), 'g')).toEqual([15, 3]); expect(spot(v.open(), 'w')).toBeNull(); expect(notes.Gulls.hex).toBe('1503');
  await v.begin(); expect(spot(v.open(), 'g')).toEqual([15, 3]); await v.go(B); expect(v.open().journey().read().state).toEqual(walked(7, 7, 99)); // and are sorted only once
});
it('those from when the plugin came with a map of its own wait for that map', async () => {
  const notes: any = { Gulls: gulls(), Wolves: wolves() }, v = await vaultOf(notes, { maps: [], following: 'g', parties: { g: old(walked(15, 3), '1503', 'Gulls'), w: old(null, '0405', 'Wolves') } });
  expect(notes.Gulls.hex).toBe('1503'); await v.go(FORMER); const r = v.open(); expect(r.journey().read().state).toEqual(walked(15, 3)); expect(spot(r, 'w')).toEqual([4, 5]);
});
it('notes written before there is a world belong to the first one made', async () => {
  const notes: any = { Wolves: wolves() }, v = await vaultOf(notes, { maps: [] }); await v.go(B); expect(spot(v.open(), 'w')).toEqual([4, 5]); await v.go(A); expect(spot(v.open(), 'w')).toBeNull();
});
it('a scene of a party opens for it in a world it has not been to', async () => {
  const v = await vaultOf({ Gulls: gulls(), Wolves: wolves() }, {}); v.open().follow('g', walked(15, 3)); await v.go(B); const notes = v.open() as import('../src/obsidian/notes').PartyNotes;
  expect(notes.travels('g')).toBe(true); expect(notes.travels('w')).toBe(false); notes.follow(null); notes.follow('g'); expect(notes.followed()?.id).toBe('g'); notes.follow('w'); expect(notes.followed()?.id).toBe('g');
});

const chart = (name: string, seed: number) => ({ v: 1, name, seed, home: 0, ground: 'p', country: 'a', countries: ['home'], towns: [] as unknown[], dangers: [] as unknown[], regions: [] as unknown[], rivers: [] as unknown[], roads: [] as unknown[] });
it('how this device likes to see the map is kept by Obsidian, and not with the journey', async () => {
  const { plugin } = await vaultOf({}, {}); plugin.own().write({ ...walked(2, 9), grid: false }); expect([...device.values()]).toEqual([expect.objectContaining({ grid: false })]); expect(plugin.own().read().view).toMatchObject({ grid: false }); expect(Object.values(plugin.kept.journeys)).toEqual([expect.not.objectContaining({ grid: false })]);
});
it('a generated world is kept beside the drawn maps, and each has the journey it had', async () => {
  const notes: any = { Gulls: gulls() }, v = await vaultOf(notes, {}); v.open().follow('g', walked(15, 3)); await pass(); const { plugin } = v;
  plugin.shelf.keep('5', chart('Sagria', 5)); plugin.choose('5'); await pass(); expect(plugin.world.chart.name).toBe('Sagria'); expect(plugin.notes.journey().read().state).toBeNull(); plugin.notes.journey().write(walked(2, 9)); await pass(); expect(notes.Gulls.hex).toBe('0209');
  expect(plugin.worlds.map((w: any) => w.name)).toEqual(['Sagria', 'A']); await v.begin(); expect(v.plugin.world.chart.name).toBe('Sagria'); expect(v.plugin.notes.journey().read().state).toEqual(walked(2, 9)); // after a restart too
  v.plugin.choose('drawn'); await pass(); expect(v.plugin.world.chart).toBeUndefined(); expect(v.plugin.world.maps).toEqual([A]); expect(notes.Gulls.hex).toBe('1503'); expect(v.plugin.notes.journey().read().state).toEqual(walked(15, 3));
});
it('deleting a generated world takes its journeys and its scenes with it, and nothing else', async () => {
  const scene = (path: string) => ({ path, pictures: [] as string[], explored: '', at: [0, 0] }), v = await vaultOf({ Gulls: gulls() }, { world: '5', charts: { 5: JSON.stringify(chart('Sagria', 5)), 6: JSON.stringify(chart('Cuthia', 6)) }, journeys: { 5: walked(1, 1), 6: walked(2, 2), 1: walked(3, 3) }, scenes: { '': scene('old'), '5/': scene('five'), '5/g': scene('five-g'), '6/': scene('six') } });
  expect(v.plugin.world.chart.seed).toBe(5); v.plugin.shelf.forget('5'); await pass(); expect(v.plugin.world.maps).toEqual([A]); expect(Object.keys(v.disk.charts)).toEqual(['6']); expect(Object.keys(v.disk.scenes).sort()).toEqual(['', '6/']); expect(Object.keys(v.disk.journeys).sort()).toEqual(['1', '6']);
});
it('a generated world that is no longer there gives way to the drawn maps', async () => { const { plugin } = await vaultOf({ Gulls: gulls() }, { world: '5' }); expect(plugin.world.maps).toEqual([A]); });
it('the same land with the other hexes is another world, whose numbers are its own', async () => {
  const notes: any = { Gulls: gulls(), 'Old mill': { hex: '0412' } }, v = await vaultOf(notes, {}), { plugin } = v; v.open().follow('g', walked(15, 3)); await pass(); const flat = { ...chart('Sagria', 5), tops: 'flat' as const };
  plugin.shelf.keep('5', chart('Sagria', 5)); plugin.shelf.keep('5-flat', flat); expect(Object.keys(plugin.kept.charts).sort()).toEqual(['5', '5-flat']);
  plugin.choose('5'); await pass(); plugin.notes.journey().write(walked(2, 9)); await pass(); expect(notes.Gulls.hex).toBe('0209'); expect(plugin.grid).toBe(POINTY); expect(plugin.hexes.notes()[0].at).toEqual([4, 12]);
  plugin.choose('5-flat'); await pass(); expect(plugin.grid).toBe(FLATTOP); expect(plugin.notes.journey().read().state).toBeNull(); expect(plugin.hexes.notes()[0].at).toEqual(FLATTOP.hexOf('0412'));
  plugin.notes.journey().write(walked(3, -20)); await pass(); expect(notes.Gulls.hex).toBe(FLATTOP.num(3, -20)); expect(notes.Gulls.hex).toBe('-0703'); await v.begin(); expect(v.plugin.world.chart.tops).toBe('flat'); expect(v.plugin.notes.journey().read().state).toEqual(walked(3, -20));
  v.plugin.choose('5'); await pass(); expect(notes.Gulls.hex).toBe('0209'); v.plugin.shelf.forget('5-flat'); expect(Object.keys(v.plugin.kept.charts)).toEqual(['5']);
});
it('a world is in 2D only when the GM says so, and keeps its journey either way', async () => {
  const v = await vaultOf({ Gulls: gulls() }, { world: '5', charts: { 5: JSON.stringify(chart('Sagria', 5)), 6: JSON.stringify(chart('Cuthia', 6)) }, journeys: { 5: walked(1, 1) } }); expect(v.plugin.plain).toBe(false); // saved before there was a choice
  v.plugin.plain = true; await pass(); expect(v.disk.plain).toEqual(['5']); expect(v.disk.journeys[5]).toEqual(walked(1, 1)); expect(v.disk.charts[5]).toBe(JSON.stringify(chart('Sagria', 5)));
  await v.begin(); expect(v.plugin.plain).toBe(true); v.plugin.tab({}); expect(screen.sides).toMatchObject({ flat: true, alone: true }); // no 3D map, also without Atlas
  v.plugin.choose('6'); expect(v.plugin.plain).toBe(false); v.plugin.choose('drawn'); v.plugin.plain = true; expect(v.plugin.plain).toBe(false); v.plugin.choose('5'); expect(v.plugin.plain).toBe(true);
  v.plugin.plain = false; v.open(); expect(screen.options).not.toBeNull(); v.plugin.plain = true; v.plugin.shelf.forget('5'); await pass(); expect(v.disk.plain).toEqual([]);
});
it('without Atlas a world opens in 3D, and then in whichever it was last seen in', async () => {
  const v = await vaultOf({ Gulls: gulls() }, { world: '5', charts: { 5: JSON.stringify(chart('Sagria', 5)), 6: JSON.stringify(chart('Cuthia', 6)) } }); v.plugin.tab({}); expect(screen.sides).toMatchObject({ flat: false, alone: false });
  screen.sides.flipped(true); await pass(); expect(v.disk.flats).toEqual(['5']); await v.begin(); v.plugin.tab({}); expect(screen.sides.flat).toBe(true); v.plugin.choose('6'); v.plugin.tab({}); expect(screen.sides.flat).toBe(false);
  v.plugin.choose('5'); v.plugin.tab({}); screen.sides.flipped(false); await pass(); expect(v.disk.flats).toEqual([]); screen.sides.flipped(true); v.plugin.shelf.forget('5'); await pass(); expect(v.disk.flats).toEqual([]);
});
it('a tab in 3D has no way to 2D while Atlas is on, whose scene that is', async () => {
  const v = await vaultOf({ Gulls: gulls() }, { world: '5', charts: { 5: JSON.stringify(chart('Sagria', 5)) } }); Object.defineProperty(v.plugin.atlas, 'ready', { value: true }); v.plugin.tab({}); expect(screen.sides).toMatchObject({ flat: false, alone: true });
});
it('the 2D map in the tab and the 3D one share the journey of the party that is followed', async () => {
  const v = await vaultOf({ Gulls: gulls() }, { world: '5', charts: { 5: JSON.stringify(chart('Sagria', 5)) } }); v.open().follow('g', walked(2, 9)); await pass(); v.plugin.tab({}); screen.sides.sheet({}); const { bridge } = screen.flat;
  expect(screen.flat.chart.name).toBe('Sagria'); expect(bridge).toMatchObject({ logs: true, button: { text: 'Open as Atlas scene' } }); expect(bridge.sheets).toBe(v.plugin.sheets); expect(bridge.roster.followed().id).toBe('g');
  bridge.roster.journey().write(walked(3, 9)); (await screen.sides.solid())({}); expect(screen.options.bridge.roster.journey().read().state).toEqual(walked(3, 9));
});
it('worlds of drawn maps have only their 3D map in the tab', async () => { const v = await vaultOf({ Gulls: gulls() }, {}); screen.sides = null; v.plugin.tab({}); expect(screen.sides).toBeNull(); });
it('nonsense for the worlds in 2D only is as if nothing was saved', async () => { const { plugin } = await vaultOf({ Gulls: gulls() }, { plain: 'all' }); expect(plugin.kept.plain).toEqual([]); });
it('the newest world comes first in the list, whatever the seeds, and also after a restart', async () => {
  const v = await vaultOf({ Gulls: gulls() }, { maps: [], charts: { 50: JSON.stringify(chart('Old', 50)) } }), names = () => v.plugin.worlds.map((w: any) => w.name); // Old is from before the order was kept
  for (const [name, seed] of [['First', 900], ['Second', 5], ['Third', 300]] as const) v.plugin.shelf.keep('', chart(name, seed)); expect(names()).toEqual(['Third', 'Second', 'First', 'Old']);
  await pass(); await v.begin(); expect(names()).toEqual(['Third', 'Second', 'First', 'Old']); v.plugin.shelf.forget('5'); v.plugin.shelf.keep('', chart('First', 900)); expect(names()).toEqual(['First', 'Third', 'Old']); expect(v.plugin.kept.made).toEqual(['300', '900']);
});
it('a party moved through its note leaves the ice and what it met behind', async () => {
  const notes: any = { Gulls: gulls() }, v = await vaultOf(notes, {}); v.open().follow('g', { ...walked(15, 3), ice: true, met: { text: 'Wolves' } as State['met'] }); await pass(); await v.write('Gulls', '1510');
  const s = v.open().journey().read().state!; expect(s).toMatchObject({ q: 15, r: 10, placed: true, met: { text: 'Wolves', gone: true } }); expect(s).not.toHaveProperty('ice');
});
it('draws the 2D map of a tab in the style of its world, and keeps another that is chosen there', async () => {
  const chart = { v: 1, name: 'Sagria', seed: 7, home: 0, ground: 'p', country: 'a', countries: ['home'], towns: [] as any[], dangers: [] as any[], regions: [] as any[], rivers: [] as any[], roads: [] as any[] }, v = await vaultOf({}, { world: '7', charts: { 7: JSON.stringify(chart) }, styles: { 7: 'parchment' } });
  v.plugin.tab({}); screen.sides.sheet({}); expect(screen.flat.art).toBe('parchment'); screen.flat.onArt('shadow'); await pass(); expect(v.disk.styles).toEqual({ 7: 'shadow' });
  screen.sides.sheet({}); expect(screen.flat.art).toBe('shadow'); screen.flat.onArt('classic'); await pass(); expect(v.disk.styles).toEqual({});
});
