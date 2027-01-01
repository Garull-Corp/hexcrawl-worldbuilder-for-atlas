// The notes on hexes as a vault has them: which count, and what the map writes into them.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { FLATTOP, POINTY } from '../src/generator/hex';
import { VaultHexes } from '../src/obsidian/hexes';

const said = vi.hoisted(() => [] as string[]);
const drawn = vi.hoisted(() => [] as string[]);
vi.mock('obsidian', () => ({
  Notice: class { constructor(t: string) { said.push(t); } }, Component: class { load() {} unload() {} }, MarkdownRenderer: { render: async (_: unknown, md: string, el: any) => { drawn.push(`${el.who}: ${md}`); } }, normalizePath: (p: string) => p,
  TFile: class { extension = 'md'; constructor(public path: string) {} get name() { return this.path.replace(/^.*\//, ''); } get basename() { return this.name.replace(/\.md$/, ''); } },
}));

async function vaultWith(files: Record<string, Record<string, any>>, texts: Record<string, string> = {}) {
  const { TFile } = await import('obsidian'), make = (p: string) => new (TFile as any)(p), all: any[] = Object.keys(files).map(make), props = new Map<any, any>(all.map(f => [f, files[f.path]])), on: Record<string, (...a: any[]) => void> = {}, made: string[] = [], folders = new Set<string>();
  const hear = (what: string, f: () => void) => { on[what] = f; }, find = (p: string) => all.find(f => f.path === p) ?? null, ways = { hexNotes: true, hexFolder: 'hexes', grid: POINTY }, app = {
    vault: { on: hear, getMarkdownFiles: () => all, getFileByPath: find, getFolderByPath: (p: string) => folders.has(p) || null, createFolder: async (p: string) => { folders.add(p); }, cachedRead: async (f: any) => texts[f.path] ?? '', create: async (p: string, text: string) => { const f = make(p); all.push(f); made.push(text); return f; } },
    workspace: { onLayoutReady: (f: () => void) => f() }, metadataCache: { on: hear, getFileCache: (f: any) => ({ frontmatter: props.get(f) }) }, fileManager: { processFrontMatter: async (f: any, change: (p: any) => void) => change(props.get(f)) },
  };
  const hexes = new VaultHexes({ app, registerEvent() {}, register() {} } as unknown as Plugin, ways); let told = 0; await vi.advanceTimersByTimeAsync(100); hexes.watch(() => told++);
  const write = async (p: string, to: Record<string, any>) => { const f = find(p); props.set(f, to); on.changed(f); await vi.advanceTimersByTimeAsync(100); };
  return { hexes, files: (p: string) => props.get(find(p)), write, on, find, made, ways, told: () => told, list: () => hexes.notes().map(n => [n.id, n.at.join(), n.sign, n.shown]) };
}
beforeEach(() => { said.length = drawn.length = 0; vi.useFakeTimers(); vi.stubGlobal('window', globalThis); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('any note with a hex counts, wherever it is, but no party and no other plugin\'s color', async () => {
  const v = await vaultWith({ 'locations/Bodrum.md': { hex: '0412', marker: 'settlement', 'marker-shown': true }, 'Stones.md': { hex: 312 }, 'North.md': { hex: '-0412', marker: 'none' }, 'parties/Gulls.md': { hex: '0412', side: 'players' }, 'Red.md': { hex: '#ff0000' }, 'Plain.md': {} });
  expect(v.list()).toEqual([['North.md', '-4,12', null, false], ['locations/Bodrum.md', '4,12', 'settlement', true], ['Stones.md', '3,12', 'note', false]].sort((a, b) => parseInt(a[1] as string) - parseInt(b[1] as string))); expect(said).toEqual([]);
});
it.each(['yes', 'true', 1, null, undefined, false])('a marker is hidden from players while the note says %s', async v => { expect((await vaultWith({ 'A.md': { hex: '0412', 'marker-shown': v } })).list()[0][3]).toBe(false); });
it('what is changed by hand is taken in, and a hex there is not is told once', async () => {
  const v = await vaultWith({ 'A.md': { hex: '0412' } }); await v.write('A.md', { hex: '0512', marker: 'cave' }); expect(v.list()).toEqual([['A.md', '5,12', 'cave', false]]);
  await v.write('A.md', { hex: 'north' }); expect(v.list()).toEqual([]); await v.write('A.md', { hex: 'north', marker: 'cave' }); expect(said).toEqual(['A: there is no hex north. Write its number as on the map, such as 1503 or -0412.']); await v.write('A.md', {}); expect(said).toHaveLength(1);
  v.ways.hexNotes = false; await v.write('A.md', { hex: 'south', marker: 'cave' }); expect(said).toHaveLength(1);
});
it('the map hears of a new text too, but not of notes without a hex', async () => { const v = await vaultWith({ 'A.md': { hex: '0412' }, 'B.md': {} }); await v.write('B.md', {}); expect(v.told()).toBe(0); await v.write('A.md', { hex: '0412' }); expect(v.told()).toBe(1); });
it('linking, marking, showing and unlinking write three properties and leave the others', async () => {
  const v = await vaultWith({ 'A.md': { title: 'The Tar', tags: ['tar'] } }); await v.hexes.link('A.md', [4, 12]); expect(v.files('A.md')).toEqual({ title: 'The Tar', tags: ['tar'], hex: '0412' }); expect(v.hexes.notes()[0].name).toBe('The Tar');
  await v.hexes.mark('A.md', 'lair'); await v.hexes.show('A.md', true); expect(v.files('A.md')).toMatchObject({ marker: 'lair', 'marker-shown': true }); expect(v.list()).toEqual([['A.md', '4,12', 'lair', true]]);
  await v.hexes.mark('A.md', null); expect(v.files('A.md').marker).toBe('none'); await v.hexes.show('A.md', false); expect('marker-shown' in v.files('A.md')).toBe(false); await v.hexes.show('A.md', true); await v.hexes.unlink('A.md'); expect(v.files('A.md')).toEqual({ title: 'The Tar', tags: ['tar'] }); expect(v.list()).toEqual([]); expect(said).toEqual([]);
});
it('a note that moves to another hex is hidden from players there', async () => { const v = await vaultWith({ 'A.md': { hex: '0412', 'marker-shown': true } }); await v.hexes.link('A.md', [5, 12]); expect(v.list()).toEqual([['A.md', '5,12', 'note', false]]); });
it('the search leaves out parties and what the hex has already, and says where a note is now', async () => {
  const v = await vaultWith({ 'a/Tar Flats.md': { hex: '0412' }, 'a/Tar Pit.md': { hex: '0512' }, 'Old Tar.md': {}, 'parties/Tar.md': { side: 'players' } });
  expect(v.hexes.search('tar', [4, 12])).toEqual([{ id: 'a/Tar Pit.md', name: 'Tar Pit', about: 'a, now on hex 0512' }, { id: 'Old Tar.md', name: 'Old Tar', about: '' }]); expect(v.hexes.search(' ', [4, 12])).toEqual([]);
});
it('a new note has its hex and a callout for the players, and takes no other\'s place', async () => {
  const v = await vaultWith({}); await v.hexes.add('Ring: of/stones', [-4, 12]); expect(v.list()).toEqual([['hexes/Ring of stones.md', '-4,12', 'note', false]]); expect(v.made[0]).toBe('---\nhex: "-0412"\nmarker: note\n---\n> [!players]\n> \n\n');
  await expect(v.hexes.add('ring of stones', [4, 12])).rejects.toThrow('There is a note of that name already'); await expect(v.hexes.add(' / ', [4, 12])).rejects.toThrow('Give the note a name.');
});
it('it is known again under another name, and gone when deleted; its folder is followed', async () => {
  const v = await vaultWith({ 'hexes/A.md': { hex: '0412' } }), f = v.find('hexes/A.md'); v.on.rename({ path: 'land/hexes' }, 'hexes'); f.path = 'land/hexes/B.md'; v.on.rename(f, 'hexes/A.md'); expect(v.ways.hexFolder).toBe('land/hexes'); expect(v.hexes.notes()).toMatchObject([{ id: 'land/hexes/B.md', name: 'B' }]); v.on.delete(f); expect(v.list()).toEqual([]);
});
it('the two halves are drawn apart', async () => {
  const v = await vaultWith({ 'A.md': { hex: '0412' } }, { 'A.md': '---\nhex: "0412"\n---\n> [!players]\n> Smoke.\n\nLich.' }), el = (who: string) => ({ who, addEventListener() {} }) as unknown as HTMLElement; await v.hexes.render('A.md', el('players'), el('gm')); expect(drawn).toEqual(['players: Smoke.', 'gm: Lich.']);
});
it('a number is the hex that bears it on the map at hand: with flat tops another one, and known again when the world is', async () => {
  const v = await vaultWith({ 'A.md': { hex: '0412' } }); (v.ways as { grid: typeof POINTY }).grid = FLATTOP; v.hexes.turn(); const at = FLATTOP.hexOf('0412'); expect(v.list()[0][1]).toBe(at.join()); expect(at).not.toEqual([4, 12]);
  await v.hexes.link('A.md', FLATTOP.hexOf('0511')); expect(v.files('A.md').hex).toBe('0511'); v.ways.grid = POINTY; v.hexes.turn(); expect(v.list()[0][1]).toBe('5,11');
});
