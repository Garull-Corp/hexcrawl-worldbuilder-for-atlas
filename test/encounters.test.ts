// Random encounters: when they come, and how the GM's tables are read. The dice are loaded here.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { camped, idled, type Walk } from '../src/map/clock';
import { RULES } from '../src/map/rules';
import { citedIn, aimOf, choiceOf, due, linkTo, metAtRest, metOnWay, named, oddsOf, pick, rollIn, tableFor, tableIn, type Checks, type Met } from '../src/party/encounters';
import { partyOf, stepOf } from '../src/party/journey';
import { VaultEncounters, fightText } from '../src/obsidian/encounters';

const mock = vi.hoisted(() => { class TFile { extension: string; stat = { mtime: 1 }; name: string; basename: string; constructor(public path: string) { this.name = path.replace(/^.*\//, ''); this.extension = this.name.replace(/^.*\./, ''); this.basename = this.name.replace(/\.[^.]*$/, ''); } } class TFolder { children: any[] = []; name: string; constructor(public path: string) { this.name = path.replace(/^.*\//, ''); } } return { TFile, TFolder }; });
vi.mock('obsidian', () => ({ ...mock, Component: class { load() {} unload() {} }, MarkdownRenderer: { render: async () => {} }, loadPdfJs: async () => ({ getDocument: ({ url }: { url: string }) => ({ promise: url.includes('torn') ? Promise.reject(Error('torn')) : Promise.resolve({ getPageLabels: async () => url.includes('plain') ? null : ['i', 'ii', '1', '2', '3'] }), destroy() {} }) }) }));
afterEach(() => { vi.restoreAllMocks(); });

const always = () => 0, never = () => .999, dice = (...n: number[]) => () => n.length > 1 ? n.shift()! : n[0];
const watch: Checks = { on: true, by: 'watch', every: 4, chance: 15 }, hexes: Checks = { ...watch, by: 'hex' }, dusk: Walk = { t: 21, walked: 6, rested: 8, pushed: 0, still: 21 };

describe('a check', () => {
  it('falls on the clock, and never twice', () => { expect(due(8, 16, 4)).toEqual([12, 16]); expect(due(16, 19.9, 4)).toEqual([]); expect(due(12, 12, 4)).toEqual([]); let t = 8; const all: number[] = []; for (let i = 0; i < 24; i++) { all.push(...due(t, t + 4 / 3, 4)); t += 4 / 3; } expect(all).toEqual([12, 16, 20, 24, 28, 32, 36, 40]); });
  it('strikes as often as its chance says', () => { expect(metOnWay(watch, 8, 12, () => .149)).toBe(true); expect(metOnWay(watch, 8, 12, () => .15)).toBe(false); expect(metOnWay({ ...watch, chance: 100 }, 8, 12, never)).toBe(true); });
  it('by the watch is due only when one has passed; by the hex, in each', () => { expect(metOnWay(watch, 8, 10, always)).toBe(false); expect(metOnWay(hexes, 8, 10, always)).toBe(true); });
  it('comes to each watch of a rest in turn', () => { const to = camped(dusk); expect(to.t).toBe(32); expect(metAtRest(watch, dusk, to, RULES, undefined, always)).toBe(24); expect(metAtRest(watch, dusk, to, RULES, undefined, dice(.9, 0))).toBe(28); expect(metAtRest(watch, dusk, to, RULES, undefined, never)).toBeNull(); });
  it('by the hex comes once in a long rest, while the party sleeps, and not in a short one', () => {
    const to = camped(dusk); expect(metAtRest(hexes, dusk, to, RULES, undefined, dice(0, 0))).toBe(24); expect(metAtRest(hexes, dusk, to, RULES, undefined, dice(0, .5))).toBe(28); expect(metAtRest(hexes, dusk, idled(dusk, 1), RULES, undefined, always)).toBeNull();
    let asked = 0; metAtRest(hexes, dusk, idled(dusk, 60), RULES, undefined, () => { asked++; return .99; }); expect(asked).toBe(3);
  });
  it('by the hex does not come again to a rest it broke off, but to the next', () => { const at = idled(dusk, 5); expect(at).toMatchObject({ t: 26, still: 21, walked: 6 }); expect(camped(at).t).toBe(32); expect(metAtRest(hexes, at, camped(at), RULES, 26, always)).toBeNull(); expect(metAtRest(hexes, dusk, camped(dusk), RULES, 21, dice(0, .5))).toBe(28); });
});
it('a long rest that was broken off goes on where it was', () => { const w: Walk = { t: 40, walked: 8, rested: 8, pushed: 0, still: 40 }, half = idled(w, 4); expect(half).toMatchObject({ t: 44, walked: 8 }); expect(camped(half)).toEqual(camped(w)); });
it('what was met belongs to the journey, and to the step that Undo takes back', () => { const met = { text: 'x' } as Met; expect(partyOf({ met }).met).toBe(met); expect(stepOf({ met }).met).toBe(met); });

describe('what the GM chose', () => {
  it('is off, with 15 in 100 every 4 hours, when nothing sensible was saved', () => { for (const s of [undefined, null, 'x', { on: 1, by: 'day', every: 0, chance: 900, names: 5, tables: { plains: { day: 3 } } }]) expect(choiceOf(s)).toMatchObject({ on: false, by: 'watch', every: 4, chance: 15, names: '', tables: { any: { day: '', night: '' }, plains: { day: '', night: '' } } }); });
  it('is kept', () => { const c = choiceOf({ on: true, by: 'hex', every: 6, chance: 30, names: 'APL 5', tables: { swamp: { day: '[[a]]', night: '' } } }); expect(choiceOf(JSON.parse(JSON.stringify(c)))).toEqual(c); expect(c.tables.swamp.day).toBe('[[a]]'); });
  it('is a table for the terrain before one for any, and by night one for the night', () => {
    const c = choiceOf({ tables: { any: { day: 'A', night: 'N' }, swamp: { day: 'S' }, desert: { night: 'D' } } });
    expect([tableFor(c, 'swamp', false), tableFor(c, 'swamp', true), tableFor(c, 'desert', false), tableFor(c, 'desert', true), tableFor(c, 'plains', true)]).toEqual(['S', 'S', 'A', 'D', 'N']); expect(tableFor(choiceOf({}), 'plains', true)).toBe('');
  });
});

describe('a link', () => {
  it.each([['[[encounters^level-11]]', 'encounters', [], 'level-11'], ['[[encounters#^level-11|Arctic]]', 'encounters', [], 'level-11'], ['`dice:[[a/b^c]]`', 'a/b', [], 'c'], ['[[t#Arctic#(Levels 17-20)]]', 't', ['Arctic', '(Levels 17-20)'], ''], ["atlas-vtt/collections/Default/encounters/Heliana's Guide/Arctic/", "atlas-vtt/collections/Default/encounters/Heliana's Guide/Arctic", [], ''], ['[[x\\|y]]', 'x', [], '']])('%s is understood', (s, path, heads, block) => { expect(aimOf(s)).toEqual({ path, heads, block }); });
  it('to nothing is none', () => { for (const s of ['', '[[#Here]]', '[[^x]]']) expect(aimOf(s)).toBeNull(); });
  it('is written with another path', () => { expect(linkTo(aimOf('[[a^b]]')!, 'x/y.md')).toBe('[[x/y#^b]]'); expect(linkTo(aimOf('[[a#B#C]]')!, 'y')).toBe('[[y#B#C]]'); });
});

const NOTE = `---
a: "| x |"
---
\`\`\`
| no |
| --- |
| code |
\`\`\`
## Arctic

### (Levels 11-16)

| The party encounters... |
| --- |
| a [[yeti\\|big yeti]]. |
|  |
| two **trolls** |
^cold-low

### (Levels 17-20)

| Who |
|:-:|
| a dragon |

^cold-high

## Desert

### (Levels 11-16)

> | d6 | Who | Where |
> | --- | --- | --- |
> | 1-3 | ants | dunes |
> | 4–5 | asps | |
> | 6 | a sphinx | a tomb |

## Empty
`, at = (link: string) => tableIn(NOTE, aimOf(link)!)?.rows.map(r => r[0]);
describe('a table', () => {
  it('is found by its block, by its headings, or as the first of the note', () => {
    expect(at('[[n]]')).toEqual(['a [[yeti|big yeti]].', 'two **trolls**']); expect(at('[[n^cold-high]]')).toEqual(['a dragon']); expect(at('[[n#^cold-low]]')).toHaveLength(2); expect(at('[[n#Desert]]')).toEqual(['1-3', '4–5', '6']);
    expect(at('[[n#Arctic#(Levels 17-20)]]')).toEqual(['a dragon']); expect(at('[[n#desert#(levels 11-16)]]')).toHaveLength(3); expect(at('[[n#(Levels 11-16)]]')).toHaveLength(2);
  });
  it('is none where there is none', () => { for (const l of ['[[n#Empty]]', '[[n^warm]]', '[[n#Desert#(Levels 17-20)]]', '[[n#Forest]]']) expect(at(l)).toBeUndefined(); });
  it('goes by the numbers of its first column', () => {
    const t = tableIn(NOTE, aimOf('[[n#Desert]]')!)!; expect(oddsOf(t)).toEqual([3, 2, 1]); expect([0, .49, .5, .83, .84, .999].map(n => pick(t, () => n))).toEqual(['ants\n\n**Where:** dunes', 'ants\n\n**Where:** dunes', 'asps', 'asps', 'a sphinx\n\n**Where:** a tomb', 'a sphinx\n\n**Where:** a tomb']);
  });
  it('reads a d100, whose last number is 00', () => { const t = (...a: string[]) => oddsOf({ head: ['', ''], rows: a.map(x => [x, 'y']) }); expect(t('01-05', '06–95', '96-00')).toEqual([5, 90, 5]); expect(t('**1**', '2', '3 to 4')).toEqual([1, 1, 2]); expect(t('1-3', 'wolves')).toBeNull(); expect(t('5-2')).toBeNull(); });
  it('has rows that are all as likely where it has no numbers', () => { const t = { head: ['Who'], rows: [['a'], ['b']] }; expect(oddsOf(t)).toBeNull(); expect([0, .49, .5, .999].map(n => pick(t, () => n))).toEqual(['a', 'a', 'b', 'b']); });
});

it('dice are rolled where they stand, and not in links, addresses and code', () => {
  const low = (s: string) => rollIn(s, always), high = (s: string) => rollIn(s, never);
  expect(high('2d6 **kobolds** and 2d4 + 3 thugs')).toBe('2d6 (12) **kobolds** and 2d4 + 3 (11) thugs'); expect(low('1d4-3 rats, 2d6 × 10 ft')).toBe('1d4-3 (0) rats, 2d6 × 10 (20) ft'); expect(low('1d4 + 2d6')).toBe('1d4 (1) + 2d6 (2)');
  for (const s of ['roll a d20', '[[2d6 wolves]]', '[1](http://x.y/2d6)', 'https://x.y/2d6', '`dice: 2d6`', 'DC 25', 'a1d6', '0d6']) expect(low(s)).toBe(s); expect(low('[1d6 trolls](u)')).toBe('[1d6 (1) trolls](u)');
});
it('a name has the words as wholes', () => { expect(named('APL 12 · Frostnip', 'apl 12')).toBe(true); expect(named('APL 12 · Frostnip', 'APL 1')).toBe(false); expect(named('APL 01 · (x)', '(x)')).toBe(true); expect(named('any', ' ')).toBe(true); });

const fight = (name: string, id: string, tokens: any[] = [{ name: 'Wolf', statblockPath: 'bestiary/wolf.md' }, { name: 'Wolf', statblockPath: 'bestiary/wolf.md' }]) => JSON.stringify({ description: `About ${id}`, tokens, atlasRecord: { name, id } });
function vaultWith(files: Record<string, string>, tables: any, names = '') {
  const all = Object.keys(files).map(p => new mock.TFile(p)), folders = new Map<string, any>(), on: Record<string, (...a: any[]) => void> = {}, folder = (p: string): any => { if (!folders.has(p)) { const f = new mock.TFolder(p); folders.set(p, f); if (p.includes('/')) folder(p.replace(/\/[^/]*$/, '')).children.push(f); } return folders.get(p); };
  for (const f of all) if (f.path.includes('/')) folder(f.path.replace(/\/[^/]*$/, '')).children.push(f); const shown: any[] = [];
  const app = { plugins: { plugins: { 'atlas-vtt': { api: { assetManager: { open: (...a: any[]) => shown.push(a) } } } } }, vault: { on: (k: string, f: () => void) => { on[k] = f; }, getFolderByPath: (p: string) => folders.get(p) ?? null, getFiles: () => all, getResourcePath: (f: any) => f.path, getMarkdownFiles: () => all.filter(f => f.extension === 'md'), cachedRead: async (f: any) => files[f.path] },
    metadataCache: { getFirstLinkpathDest: (p: string) => all.find(f => [f.path, f.path.replace(/\.md$/, ''), f.name, f.extension === 'md' ? f.basename : ''].includes(p)) ?? null, getFileCache: (): null => null } };
  const choice = choiceOf({ on: true, tables, names }); let saves = 0; return { v: new VaultEncounters({ app, registerEvent() {} } as unknown as Plugin, choice, () => saves++), choice, on, shown, saves: () => saves };
}
const COLD = 'atlas-vtt/collections/Default/encounters/Arctic', ATLAS = { [`${COLD}/1/a.json`]: fight('APL 1 · Frost', 'a'), [`${COLD}/1/b.json`]: fight('APL 12 · Frost', 'b'), [`${COLD}/bad.json`]: '{' };

describe('in the vault', () => {
  it('a table in a note is rolled on', async () => { const { v } = vaultWith({ 'tables/enc.md': NOTE }, { arctic: { day: '[[tables/enc#^cold-high]]' } }); const r = await v.roll('arctic', true); expect(r).toEqual({ text: 'a dragon', from: 'tables/enc.md' }); expect(v.shows(r)).toBe(false); });
  it('a folder of Atlas\'s gives one of its encounters, with the words in its name, which Atlas can show', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {}); const { v, shown } = vaultWith(ATLAS, { any: { day: COLD } }, 'APL 12'), r = await v.roll('swamp', false); expect(r).toEqual({ text: '**APL 12 · Frost**\n\nAbout b\n\n- 2 × [[bestiary/wolf|Wolf]]', from: `${COLD}/1/b.json`, atlas: 'b' });
    expect(v.shows(r)).toBe(true); v.show(r); expect(shown).toEqual([['encounters', { ids: ['b'] }]]);
  });
  it('a row that links an encounter of Atlas\'s can be shown there too', async () => { const { v } = vaultWith({ ...ATLAS, 'n.md': `| Who |\n| --- |\n| [[${COLD}/1/a.json\\|Frost]] |` }, { any: { day: '[[n]]' } }); expect(await v.roll('plains', false)).toMatchObject({ atlas: 'a', from: 'n.md' }); });
  it('what is missing is said, and never thrown', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {}); const { v, choice } = vaultWith({ ...ATLAS, 'n.md': 'nothing' }, { any: { day: '[[n]]' }, swamp: { day: '[[gone]]' }, arctic: { day: COLD } }, 'APL 7');
    expect((await v.roll('plains', false)).fault).toMatch(/no table at/); expect((await v.roll('swamp', false)).fault).toMatch(/not in this vault/); expect((await v.roll('arctic', false)).fault).toMatch(/“APL 7”/); choice.tables.any.day = ''; expect((await v.roll('plains', false)).fault).toMatch(/No table is linked/);
  });
  it('a link is kept with its whole path, and a wrong one is not taken', async () => { const { v } = vaultWith({ ...ATLAS, 'tables/enc.md': NOTE }, {}); expect(await v.settle('dice:[[enc^cold-low]]')).toBe('[[tables/enc#^cold-low]]'); expect(await v.settle(COLD + '/')).toBe(COLD); expect(await v.settle(' ')).toBe(''); await expect(v.settle('[[enc^warm]]')).rejects.toThrow('no table'); await expect(v.settle('[[nope]]')).rejects.toThrow('no such'); await expect(v.settle('tables')).rejects.toThrow('no Atlas'); });
  it('links follow notes and folders that are renamed', () => {
    const { choice, on, saves } = vaultWith({}, { any: { day: '[[tables/enc#^x]]', night: COLD } }); on.rename({ path: 'tables/all.md' }, 'tables/enc.md'); expect(choice.tables.any.day).toBe('[[tables/all#^x]]'); on.rename({ path: 'lists' }, 'tables'); expect(choice.tables.any.day).toBe('[[lists/all#^x]]');
    on.rename({ path: COLD.replace('Arctic', 'Ice') }, COLD); expect(choice.tables.any.night).toBe(COLD.replace('Arctic', 'Ice')); expect(saves()).toBe(3); on.rename({ path: 'b.md' }, 'a.md'); expect(saves()).toBe(3);
  });
  it('those of an encounter are counted, dice and all', () => { expect(fightText({ name: 'X', id: '', about: '', tokens: [{ name: 'Wolf', note: '', quantity: '2d4' }, { name: 'Wolf', note: '', quantity: '1' }, { name: 'Elk', note: '', quantity: '3' }] })).toBe('**X**\n\n- 2d4 + 1 × Wolf\n- 3 × Elk'); });
});

describe('books', () => {
  const BOOKS = ['Core Rulebook', 'Helianas Guide to monster hunting v2.02', 'larsenes-ledger-v1.067', 'Archvillain Games - The Undying Accord v1.1', 'Guide'];
  it.each([["Arctic encounter 7, APL 12. Heliana's Guide to Monster Hunting, p. 33. Book composition: 5 berserkers.", 1, '33'], ['a ghost (Core Rulebook p. 12)', 0, '12'], ['See Larsene’s Ledger, page 7', 2, '7'], ['The Undying Accord, pp. 40-41', 3, '40']])('%s', (text, book, page) => { expect(citedIn(text, BOOKS)).toEqual({ book, page }); });
  it('the page is found by the number that is printed on it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {}); const { v } = vaultWith({ 'b/Big Book v2.1.pdf': '', 'b/plain.pdf': '', 'b/torn.pdf': '', 'Big Book.md': '' }, {});
    expect(await v.book({ text: 'Wolves. Big Book, p. 2.' })).toEqual({ link: 'b/Big Book v2.1.pdf#page=4', page: '2', name: 'Big Book v2.1' });
    for (const [text, link] of [['Big Book, p. 90', 'b/Big Book v2.1.pdf#page=90'], ['plain, p. 3', 'b/plain.pdf#page=3'], ['torn, p. 3', 'b/torn.pdf#page=3']]) expect((await v.book({ text }))?.link).toBe(link); expect(await v.book({ text: '2d6 wolves' })).toBeNull(); expect(await v.book({ fault: 'x' })).toBeNull();
  });
  it('none that is not there', () => { for (const t of ["Heliana's Guide Bonus Tracking Encounters, p. 3", '2d6 wolves', 'My Core Rulebook', 'Score Rulebook, p. 3', '']) expect(citedIn(t, BOOKS)).toBeNull(); expect(citedIn('Core Rulebook, p. 3', [])).toBeNull(); });
});
