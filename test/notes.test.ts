// What somebody writes by hand as the hex of a party's note, and what the GM hears when it names none.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { PartyNotes } from '../src/obsidian/notes';
import { FOLDER, folderOf } from '../src/obsidian/notes';
import type { Book, Ways } from '../src/obsidian/notes';
import { RULES, SYSTEMS } from '../src/map/rules';
import { POINTY } from '../src/generator/hex';

const said = vi.hoisted(() => [] as string[]);
vi.mock('obsidian', () => ({ Notice: class { constructor(t: string) { said.push(t); } }, TFile: class { extension = 'md'; basename: string; constructor(public path: string) { this.basename = path.replace(/^.*\/|\.md$/g, ''); } }, normalizePath: (p: string) => p }));

// As much of Obsidian as one note needs. write: somebody saves the note with this as its hex.
async function vaultWith(hex: unknown, side = 'players') {
  const { TFile } = await import('obsidian'), file = new (TFile as any)('parties/Gulls.md'), props: Record<string, any> = { id: 'g', side, hex }, on: Record<string, (f?: any) => void> = {}, book: Book = { following: '', parties: {} };
  const hear = (what: string, f: () => void) => { on[what] = f; }, app = {
    vault: { on: hear, getMarkdownFiles: () => [file], getFileByPath: (p: string) => p === file.path ? file : null }, workspace: { onLayoutReady: (f: () => void) => f() },
    metadataCache: { on: hear, getFileCache: () => ({ frontmatter: props }) }, fileManager: { processFrontMatter: async (_: unknown, f: (p: any) => void) => f(props) },
  };
  const notes = new PartyNotes({ app, registerEvent() {}, register() {} } as unknown as Plugin, book, () => {}, () => '1'), pass = () => vi.advanceTimersByTimeAsync(2000); on.resolved(); await pass();
  return { props, at: () => notes.parties()[0].at, write: async (v: unknown) => { props.hex = v; on.changed(file); await pass(); } };
}

beforeEach(() => { said.length = 0; vi.useFakeTimers(); vi.stubGlobal('window', globalThis); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('a negative hex sets the party down there, with and without quotes', async () => {
  const note = await vaultWith('1503'); await note.write(-412); expect(note.at()).toEqual([-4, 12]); await note.write('1503'); await note.write('-0412'); expect(note.at()).toEqual([-4, 12]); expect(said).toEqual([]);
});
it('a hex that cannot be read is told once, and changes neither the note nor where the party is', async () => {
  const note = await vaultWith('1503'); await note.write('15,03'); await note.write('15,03'); expect(said).toHaveLength(1); expect(said[0]).toMatch(/^Gulls: there is no hex 15,03\./); expect(note.props.hex).toBe('15,03'); expect(note.at()).toEqual([15, 3]);
});
it('another one is told again, and so is the same one after it was put right', async () => {
  const note = await vaultWith('1503'); await note.write('north'); await note.write(9999); expect(said).toHaveLength(2); await note.write('1504'); await note.write(9999); expect(said).toHaveLength(3);
});
it('it is told of a note that was written by hand from the start, too', async () => { await vaultWith('north'); expect(said).toHaveLength(1); });
it('an empty hex takes monsters off the map without a word', async () => {
  const note = await vaultWith('1503', 'monsters'); expect(note.at()).toEqual([15, 3]); await note.write(null); expect(note.at()).toBeNull(); await note.write('  '); expect(said).toEqual([]);
});

// A vault of several notes, by path, and what the GM has set.
async function shelf(files: Record<string, Record<string, any>>, set: Partial<Ways> = {}, saved: Partial<Book> = {}) {
  const { TFile } = await import('obsidian'), notes = Object.keys(files).map(p => new (TFile as any)(p)), on: Record<string, (...a: any[]) => void> = {}, book: Book = { following: '', parties: {}, ...saved }, ways = { grid: POINTY, lies: () => true, folder: FOLDER, rules: RULES, unit: 'mi', ...set } as { -readonly [K in keyof Ways]: Ways[K] };
  const hear = (what: string, f: () => void) => { on[what] = f; }, props = new Map(notes.map(f => [f, files[f.path]])), find = (p: string) => notes.find(f => f.path === p) ?? null, app = {
    vault: { on: hear, getMarkdownFiles: () => notes, getFileByPath: find }, workspace: { onLayoutReady: (f: () => void) => f() },
    metadataCache: { on: hear, getFileCache: (f: any) => ({ frontmatter: props.get(f) }), getFirstLinkpathDest: (): null => null, fileToLinktext: (f: any) => f.basename }, fileManager: { processFrontMatter: async (f: any, change: (p: any) => void) => change(props.get(f)) },
  };
  const roster = new PartyNotes({ app, registerEvent() {}, register() {} } as unknown as Plugin, book, () => {}, () => '1', ways), pass = () => vi.advanceTimersByTimeAsync(2000); on.resolved(); await pass();
  /** A folder or note gets another path; Obsidian tells of the folder first. */
  const rename = async (old: string, to: string) => { if (!find(old)) on.rename({ path: to }, old); for (const f of notes) if (f.path === old || f.path.startsWith(old + '/')) { const was = f.path; f.path = to + was.slice(old.length); on.rename(f, was); } await pass(); };
  return { roster, ways, rename, pass };
}
const band = (id: string, hex = '1503') => ({ id, side: 'monsters', hex }), names = (r: PartyNotes) => r.parties().map(p => p.name);

it('parties are read from the folder that was chosen, and from no other', async () => {
  const v = await shelf({ 'parties/Wolves.md': band('w'), 'world/bands/Crows.md': band('c') }, { folder: 'world/bands' }); expect(names(v.roster)).toEqual(['Crows']);
  v.ways.folder = 'parties'; v.roster.moved(); await v.pass(); expect(names(v.roster)).toEqual(['Wolves']);
});
it('a party keeps its place when its note is moved into the folder now chosen', async () => {
  const v = await shelf({ 'parties/Wolves.md': band('w') }); v.ways.folder = 'bands'; v.roster.moved(); await v.pass(); expect(names(v.roster)).toEqual([]);
  await v.rename('parties/Wolves.md', 'bands/Wolves.md'); expect(v.roster.parties()).toMatchObject([{ id: 'w', at: [15, 3] }]);
});
it('the folder is followed when it is renamed in Obsidian, or a folder above it is', async () => {
  const v = await shelf({ 'world/bands/Crows.md': band('c') }, { folder: 'world/bands' }); await v.rename('world/bands', 'world/gangs'); expect(v.ways.folder).toBe('world/gangs'); expect(names(v.roster)).toEqual(['Crows']);
  await v.rename('world', 'lands'); expect(v.ways.folder).toBe('lands/gangs'); expect(names(v.roster)).toEqual(['Crows']); await v.rename('land', 'sea'); expect(v.ways.folder).toBe('lands/gangs');
});
it('a folder is written in any way, and is never the whole vault', () => { expect(['parties', '/world/bands/', ' a \\ b ', '/', '', null, 3].map(folderOf)).toEqual(['parties', 'world/bands', 'a/b', '', '', '', '']); });
it('members are notes with the properties that were set, or any but the parties', async () => {
  const files = { 'parties/Goblins.md': band('g'), 'Goblin.md': { ac: 15, hp: 7, cr: '1/4', source: 'MM' }, 'Goblin king.md': { armour: 3 }, 'Goblin lore.md': {} }, found = async (r: Partial<typeof RULES>) => { const v = await shelf(files, { rules: { ...RULES, ...r } }); return { list: v.roster.search('goblin', 'monsters'), nobody: v.roster.nobody }; };
  const book = await found({}); expect(book.list).toMatchObject([{ name: 'Goblin', about: 'CR 1/4, AC 15, HP 7, MM' }]); expect(book.nobody).toBe('Nobody of that name has a note with an armor class and hit points.');
  const own = await found({ creature: 'armour', about: 'Armour {armour}' }); expect(own.list).toMatchObject([{ name: 'Goblin king', about: 'Armour 3' }]); expect(own.nobody).toBe('Nobody of that name has a note with armour.');
  const any = await found(SYSTEMS.generic.rules); expect(any.list.map(c => [c.name, c.about])).toEqual([['Goblin', ''], ['Goblin king', ''], ['Goblin lore', '']]); expect(any.nobody).toBe('There is no note of that name.');
});
it('the way a party has come is written in the unit that was chosen', async () => {
  const state: any = { q: 15, r: 3, t: 30, miles: 12, mode: 'foot', pace: 1 }, files: any = { 'parties/Gulls.md': { id: 'g', side: 'players', hex: '1503' } }, v = await shelf(files, {}, { parties: { g: { path: 'parties/Gulls.md', noted: '1503', worlds: { 1: { hex: '1503', state } } } } }), note = files['parties/Gulls.md'];
  v.roster.measured(); await v.pass(); expect(note.miles).toBe(12); v.ways.unit = 'km'; v.roster.measured(); await v.pass(); expect(note).toMatchObject({ kilometres: 19.3 }); expect(note).not.toHaveProperty('miles');
  v.ways.unit = 'mi'; v.roster.measured(); await v.pass(); expect(note.miles).toBe(12); expect(note).not.toHaveProperty('kilometres');
});
it('the note names what a party travels by as the GM calls it, and nothing that is off the list', async () => {
  const state: any = { q: 15, r: 3, t: 30, miles: 12, mode: 'x1', pace: 1 }, files: any = { 'parties/Gulls.md': { id: 'g', side: 'players', hex: '1503' } }, turtle = { id: 'x1', name: 'Riding a giant turtle', miles: 6, hours: 8, where: 'both' as const, paces: true, tires: true };
  const v = await shelf(files, { rules: { ...RULES, means: [...RULES.means, turtle] } }, { parties: { g: { path: 'parties/Gulls.md', noted: '1503', worlds: { 1: { hex: '1503', state } } } } }), note = files['parties/Gulls.md'], tell = async () => { v.roster.measured(); await v.pass(); return note.travel; };
  expect(await tell()).toBe('Riding a giant turtle'); state.mode = 'ship'; expect(await tell()).toBe('By ship'); v.ways.rules = RULES; state.mode = 'x1'; await tell(); expect(note).not.toHaveProperty('travel');
  state.mode = 'free:slow'; expect(await tell()).toBe('Free'); expect(note.pace).toBe('Slow'); state.mode = 'free:fast'; await tell(); expect(note).toMatchObject({ travel: 'Free', pace: 'Fast' });
});
