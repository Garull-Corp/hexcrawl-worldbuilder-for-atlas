// The travel log: what is written down of a journey, how a day of it reads, and that nothing the GM wrote in the note is ever lost.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { charted } from '../src/generator/chart';
import { POINTY } from '../src/generator/hex';
import type { Spot } from '../src/generator/types';
import { RULES } from '../src/map/rules';
import { flatMap } from '../src/obsidian/flat';
import { TravelLogs } from '../src/obsidian/logs';
import type { Shelved } from '../src/obsidian/logs';
import { setOut } from '../src/party/journey';
import type { State } from '../src/party/journey';
import { dayBox, savesLine, update } from '../src/party/log';
import type { Entry, Place, Style, Written } from '../src/party/log';

vi.mock('obsidian', () => ({ Notice: class {}, MarkdownView: class {}, TFile: class { extension = 'md'; constructor(public path: string) {} get basename() { return this.path.replace(/^.*\/|\.md$/g, ''); } }, normalizePath: (p: string) => p }));
vi.setConfig({ testTimeout: 30_000 });
const style: Style = { unit: 'mi', name: p => p[3] ? `[[places/${p[2]}|${p[2]}]]` : p[2], hex: p => POINTY.num(p[0], p[1]) };
let w = 0; beforeEach(() => { w = 0; });
const at = (q: number, name = 'Mirewood', site?: 1): Place => site ? [q, 0, name, 1] : [q, 0, name];
const go = (t: number, q: number, more: Partial<Extract<Entry, { k: 'go' }>> = {}): Entry => ({ k: 'go', w: ++w, t, end: t + 2, from: at(q - 1), to: at(q), by: 'On foot', pace: 'Normal', mi: 6, sky: 'Clear', ...more });
const rest = (t: number, end: number, name = 'Long rest', cut?: true): Entry => ({ k: 'rest', w: ++w, t, end, at: at(3), name, ...cut && { cut } });
const met = (t: number, text: string): Entry => ({ k: 'met', w: ++w, t, text });
/** A note that is kept up to date, and that the GM can change. */
const book = (text = '---\ntravel-log: x\n---\n') => { const b = { text, written: {} as Written, tell(log: Entry[], s = style) { const u = update(b.text, log, b.written, s); b.text = u.note; b.written = u.written; return b.text; } }; return b; };

describe('a day in the log', () => {
  it('tells the way in one line, with the places on it, the miles and the weather', () => {
    const day = dayBox(1, [go(8, 1, { from: at(0, 'Saltmarsh', 1) }), go(10, 2, { sky: 'Rain' }), go(12, 3, { to: at(3, 'Oldford', 1), sky: 'Rain' }), go(14, 4, { from: at(3, 'Oldford', 1), sky: 'Rain' })], style);
    expect(day).toEqual(['> [!travel] 24 miles, 4 hexes. Clear, rain', '> - 08:00 [[places/Saltmarsh|Saltmarsh]] (0000) to Mirewood (0400) through Mirewood (0100), 0200, [[places/Oldford|Oldford]] (0300). 24 miles, on foot, normal pace, until 16:00. Rain.']);
  });
  it('begins another line where the means, the pace or the hour is another', () => { for (const more of [{ by: 'Flying' }, { pace: 'Fast' }]) expect(dayBox(1, [go(8, 1), go(10, 2, more)], style)).toHaveLength(3); expect(dayBox(1, [go(8, 1), go(11, 2)], style)).toHaveLength(3); });
  it('tells rests, waits, encounters, checks and moves', () => {
    const said = dayBox(1, [rest(8, 9, 'Short rest'), rest(9, 13, ''), met(13, '2d6 (7) [[wolf]]'), rest(18, 26.5), rest(20, 21, 'Long rest', true), { k: 'saves', w: 9, t: 21, text: savesLine(2, 'Constitution save', 'DC', 11, 12) }, { k: 'moved', w: 9, t: 21, to: at(5) }, { k: 'moved', w: 9, t: 21, to: at(7) }], style).map(l => l.slice(4));
    expect(said).toEqual(['travel] No travel', '08:00 Short rest until 09:00, at Mirewood (0300).', '09:00 Waited until 13:00 (4 hours), at Mirewood (0300).', '13:00 Encounter: 2d6 (7) [[wolf]]', '18:00 Long rest until 02:30 on day 2, at Mirewood (0300).', '20:00 Long rest, broken off at 21:00, at Mirewood (0300).', '21:00 2 Constitution saves, DC 11 to 12.', '21:00 Moved to Mirewood (0700), time not counted.'].map((s, i) => i ? s : said[0]));
    expect(savesLine(1, 'Constitution save', 'DC', 11, 11)).toBe('A Constitution save, DC 11');
  });
  it('has its distances in the unit that was chosen', () => { expect(dayBox(1, [go(8, 1)], { ...style, unit: 'km' })[0]).toBe('> [!travel] 9.7 km, 1 hex. Clear'); });
});

describe('the note', () => {
  it('has a heading and a box for each day, in order, and is left alone while nothing changes', () => {
    const b = book(), log = [go(8, 1), rest(20, 28), go(32, 2)], text = b.tell(log); expect(text.match(/^## Day \d+$/gm)).toEqual(['## Day 1', '## Day 2']); expect(text).toMatch(/^---\ntravel-log: x\n---\n## Day 1\n\n> \[!travel\]/); expect(text.endsWith('%%\n')).toBe(true); expect(b.tell(log)).toBe(text);
  });
  it('goes on with the day it is, under what the GM wrote around it', () => {
    const b = book(), log = [go(8, 1)]; b.tell(log); b.text = b.text.replace('---\n## Day 1', '---\nOur story.\n\n## Day 1: The marsh') + '\nWe lost a boot.\n'; log.push(go(10, 2), go(32, 3)); b.tell(log);
    expect(b.text).toContain('Our story.\n\n## Day 1: The marsh\n\n> [!travel] 12 miles'); expect(b.text).toMatch(/%%\n\nWe lost a boot\.\n\n## Day 2\n/); expect(b.text.match(/\[!travel\]/g)).toHaveLength(2);
  });
  it('loses a day that was undone, and keeps what the GM wrote under it', () => {
    const b = book(), log = [go(8, 1)], one = b.tell(log); b.tell([...log, go(32, 2)]); expect(b.tell(log).trim()).toBe(one.trim());
    b.tell([...log, go(32, 2)]); b.text += '\nThe bridge!\n'; b.tell(log); expect(b.text).toMatch(/## Day 2\n\nThe bridge!\n$/); b.tell([...log, go(32, 2)]); expect(b.text).toMatch(/## Day 2\n\n> \[!travel\][^]*%%\n\nThe bridge!\n$/); expect(b.text.match(/## Day 2/g)).toHaveLength(1);
  });
  it('leaves one empty line between two days, whichever came first', () => { const b = book(); b.tell([go(8, 1)]); b.text += '\nOurs.\n'; b.tell([]); w = 9; b.text = b.text.replace('Day 1', 'Day 2'); b.tell([go(8, 1)]); expect(b.text).toMatch(/%%\n\n## Day 2\n\nOurs\.\n$/); });
  it('never changes a box the GM has changed, and goes on in a new one', () => {
    for (const change of [(s: string) => s.replace('on foot', 'on our knees'), (s: string) => s.replace(/(%%travel.*%%)/, '$1\n> And it rained.')]) {
      const b = book(), log = [go(8, 1)]; b.tell(log); const theirs = b.text = change(b.text); expect(b.tell(log)).toBe(theirs); log.push(go(10, 2)); b.tell(log); expect(b.text.startsWith(theirs.trimEnd())).toBe(true); expect(b.text.match(/\[!travel\] 6 miles, 1 hex/g)).toHaveLength(2);
      log.push(go(12, 3)); b.tell(log); expect(b.text.startsWith(theirs.trimEnd())).toBe(true); expect(b.text).toContain('[!travel] 12 miles, 2 hexes'); expect(b.tell([])).toContain(theirs.trim().split('\n').at(-1));
    }
  });
  it('leaves out what the GM took out, box or whole day', () => {
    const b = book(), log = [go(8, 1), go(32, 2)]; b.tell(log); b.text = b.text.replace(/## Day 1[^]*?(?=## Day 2)/, ''); const less = b.text; expect(b.tell(log)).toBe(less); b.text = b.text.replace(/> \[!travel[^]*%%\n/, ''); const none = b.text; expect(b.tell(log)).toBe(none); log.push(go(34, 3)); expect(b.tell(log)).toContain('[!travel] 6 miles, 1 hex');
  });
  it('a note that is renamed changes the links to it, and the box stays the plugin\'s', () => {
    const b = book(), log = [go(8, 1, { from: at(0, 'Saltmarsh', 1) }), met(10, 'A [[wolf]]')]; b.tell(log); b.text = b.text.replace('places/Saltmarsh|', 'towns/Salt Marsh|').replace('[[wolf]]', '[[dire wolf]]'); const now = b.text; expect(b.tell(log)).toBe(now); log.push(go(10, 2)); expect(b.tell(log).match(/\[!travel\]/g)).toHaveLength(1);
  });
  it('gets a link once there is a note to link to', () => { const b = book(), log = [go(8, 1)]; b.tell(log, { ...style, name: p => p[2] }); expect(b.text).not.toContain('[['); b.tell(log, { ...style, name: p => `[[m|${p[2]}]]` }); expect(b.text).toContain('[[m|Mirewood]]'); });
  it('takes nothing in a code block for its own, and keeps the ends of lines as they are', () => {
    const code = '```\n## Day 1\n> [!travel] x\n> %%travel 1 5 abc%%\n```\n', b = book(code); b.tell([go(8, 1)]); expect(b.text.startsWith(code)).toBe(true); expect(b.tell([])).toBe(code);
    const c = book('---\r\na: b\r\n---\r\nHello\r\n'); c.tell([go(8, 1)]); expect(c.text).not.toMatch(/[^\r]\n/); expect(c.tell([go(8, 1)]).match(/\[!travel\]/g)).toHaveLength(1);
  });
  it('whatever the GM writes between the boxes is there at the end', () => {
    let seed = 5; const dice = (n: number) => (seed = seed * 48271 % 2147483647) % n;
    for (let round = 0; round < 60; round++) {
      const b = book(), log: Entry[] = [], mine: string[] = [];
      for (let step = 0; step < 25; step++) {
        const what = dice(4); if (what < 2) log.push(go((log.at(-1)?.t ?? 6) + 2 + dice(20), 1 + step)); else if (what === 2) log.splice(Math.max(0, log.length - 1 - dice(4)));
        else { const line = `GM ${round}.${step}`, lines = b.text.split('\n'); let i = 3 + dice(Math.max(1, lines.length - 3)); while (lines[i]?.startsWith('>') && lines[i - 1]?.startsWith('>')) i++; lines.splice(i, 0, line); b.text = lines.join('\n'); mine.push(line); }
        b.tell(log); const got = b.text.split('\n'); for (const line of mine) expect(got.filter(l => l === line), b.text).toHaveLength(1); expect(b.tell(log)).toBe(b.text);
      }
    }
  });
});

describe('what the flat map writes down', async () => {
  const { chart } = await makeWorld('1'), hexes = charted(chart), home = hexes[chart.home], near = hexes.filter(h => h.t !== 'water' && POINTY.apart([h.q, h.r], [home.q, home.r]) === 2).map((h): Spot => [h.q, h.r])[0], first: State = { ...setOut([home.q, home.r]), sky: 7, wild: 7 };
  const open = (logs = true, meets?: any) => { const box = { state: first }; return { box, map: flatMap(chart, { read: () => structuredClone({ state: box.state, view: { weather: true } }), write: s => { box.state = structuredClone(s); } }, null, RULES, meets, () => {}, () => [], logs) }; };
  const kinds = (s: State) => (s.log ?? []).map(e => e.k);
  it('every hex of a counted move and every rest, and Undo takes them back', async () => {
    const { box, map } = open(); map.go(...near); expect(kinds(box.state)).toEqual([]); await map.count(false); const n = box.state.log!.length; expect(n).toBeGreaterThanOrEqual(2); expect(new Set(kinds(box.state))).toEqual(new Set(['go'])); expect((box.state.log!.at(-1) as any).to.slice(0, 2)).toEqual(near); expect(box.state.log!.at(-1)).toMatchObject({ end: box.state.t, by: 'On foot', pace: 'Normal', mi: 6, sky: 'Clear' } as any);
    await map.rest('short'); await map.rest(3); expect(box.state.log!.slice(n)).toMatchObject([{ k: 'rest', name: RULES.shortName }, { k: 'rest', name: '', end: box.state.t }]); map.undo(); map.undo(); expect(box.state.log).toHaveLength(n); map.undo(); expect(box.state.log).toEqual([]);
  });
  it('a move that is not counted, once the log has begun, and not when it is counted after all', async () => { const { box, map } = open(); await map.rest('short'); map.go(...near); expect(kinds(box.state)).toEqual(['rest', 'moved']); await map.count(false); expect(kinds(box.state)).not.toContain('moved'); });
  it('a journey by Free as free travel, and a jump as a move', async () => {
    const { box, map } = open(); map.go(...near); map.choose('free:slow', 0); await map.count(false); expect(box.state.log).toMatchObject([{ k: 'go', by: 'Free travel', mi: 6 }, { k: 'go' }]); expect(box.state.log![0]).not.toHaveProperty('pace'); map.choose('free:fast', 2); map.go(home.q, home.r); expect(kinds(box.state)).toEqual(['go', 'go', 'moved']);
  });
  it('an encounter after the rest it broke off, and only the last that was rolled', async () => {
    const meets = { checks: { on: true, by: 'watch', every: 4, chance: 100 }, roll: vi.fn(async () => ({ text: 'Wolves\n\n**Where:** here ^id' })) }, { box, map } = open(true, meets); await map.rest('long'); expect(box.state.log).toMatchObject([{ k: 'rest', cut: true, name: RULES.longName }, { k: 'met', text: 'Wolves · **Where:** here' }]);
    meets.roll.mockResolvedValue({ text: 'Bears' }); await map.reroll(); expect(box.state.log).toMatchObject([{ k: 'rest' }, { k: 'met', text: 'Bears' }]);
  });
  it('nothing while the log is switched off', async () => { const { box, map } = open(false); await map.rest('long'); expect(box.state.log).toBeUndefined(); });
});

describe('the notes of the logs', () => {
  async function vault() {
    const { TFile } = await import('obsidian'), files = new Map<string, { file: any; text: string }>(), folders = new Set<string>(), on: Record<string, (...a: any[]) => void> = {}, shelf: Shelved = {}, ways = { logging: true, logFolder: 'travel-log', grid: POINTY, unit: 'mi' as const };
    const app = {
      vault: { on: (k: string, f: any) => { on[k] = f; }, getFileByPath: (p: string) => files.get(p)?.file ?? null, getAbstractFileByPath: (p: string) => files.get(p)?.file ?? null, getFolderByPath: (p: string) => folders.has(p), createFolder: async (p: string) => { folders.add(p); }, getMarkdownFiles: () => [...files.values()].map(f => f.file), create: async (p: string, text: string) => { const file = new (TFile as any)(p); files.set(p, { file, text }); return file; }, read: async (f: any) => files.get(f.path)!.text, process: async (f: any, how: (s: string) => string) => { files.get(f.path)!.text = how(files.get(f.path)!.text); } },
      workspace: { getLeavesOfType: (): any[] => [] }, metadataCache: { getFileCache: (f: any) => ({ frontmatter: { 'travel-log': /travel-log: (.*)/.exec(files.get(f.path)!.text)?.[1] } }), getFirstLinkpathDest: (p: string) => [...files.values()].find(f => f.file.basename === p)?.file ?? null, fileToLinktext: (f: any) => f.basename },
    };
    const pins: any[] = [], logs = new TravelLogs({ app, registerEvent() {}, register() {}, save() {} } as any, shelf, ways, () => pins), tell = async (log: Entry[], party = 'p') => { logs.wrote('1', party, { log }, () => ['Gulls', 'Oona']); await vi.advanceTimersByTimeAsync(600); }, text = (p: string) => files.get(p)?.text; return { files, tell, text, ways, on, pins, app, shelf };
  }
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); return () => { vi.useRealTimers(); vi.unstubAllGlobals(); }; });
  it('makes one for each journey once something has happened, and none when it is switched off', async () => {
    const v = await vault(); await v.tell([]); expect(v.files.size).toBe(0); v.ways.logging = false; await v.tell([go(8, 1)]); expect(v.files.size).toBe(0); v.ways.logging = true; await v.tell([go(8, 1)]); await v.tell([go(8, 1)], 'other'); expect([...v.files.keys()]).toEqual(['travel-log/Gulls, Oona.md', 'travel-log/Gulls, Oona 2.md']); expect(v.text('travel-log/Gulls, Oona.md')).toContain('## Day 1');
  });
  it('follows its note to another name, also when that happened while Obsidian was closed', async () => {
    const v = await vault(), log = [go(8, 1)]; await v.tell(log); const f = v.files.get('travel-log/Gulls, Oona.md')!; v.files.clear(); f.file.path = 'sessions/Diary.md'; v.files.set(f.file.path, f); log.push(go(32, 2)); await v.tell(log); expect(v.files.size).toBe(1); expect(v.text('sessions/Diary.md')).toContain('## Day 2');
  });
  it('a note that was deleted comes back whole once the journey goes on', async () => { const v = await vault(), log = [go(8, 1)]; await v.tell(log); v.files.clear(); await v.tell(log); expect(v.files.size).toBe(0); log.push(go(32, 2)); await v.tell(log); expect(v.text('travel-log/Gulls, Oona.md')).toMatch(/## Day 1[^]*## Day 2/); });
  it('links a place by its name or by the note of its hex', async () => {
    const v = await vault(); await v.app.vault.create('Saltmarsh.md', ''); await v.app.vault.create('hexes/ford.md', ''); v.pins.push({ id: 'hexes/ford.md', name: 'ford', at: [1, 0] }, { id: 'hexes/ford.md', name: 'ford', at: [2, 0] });
    await v.tell([go(8, 1, { from: at(0, 'Saltmarsh', 1), to: at(1, 'Oldford', 1) }), go(10, 2, { from: at(1, 'Oldford', 1) }), go(12, 3)]); expect(v.text('travel-log/Gulls, Oona.md')).toContain('[[Saltmarsh|Saltmarsh]] (0000) to Mirewood (0300) through [[ford|Oldford]] (0100), Mirewood ([[ford|0200]]).');
  });
});
