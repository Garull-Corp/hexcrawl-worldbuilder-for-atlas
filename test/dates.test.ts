// Dates wherever a day is told: on the cards of a journey, in the travel log, in the party's note, and for each world of this browser.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Plugin } from 'obsidian';
import { POINTY, key } from '../src/generator/hex';
import type { Hex } from '../src/generator/types';
import { RULES } from '../src/map/rules';
import { travels } from '../src/map/travel';
import { PartyNotes } from '../src/obsidian/notes';
import type { Book } from '../src/obsidian/notes';
import { TravelLogs } from '../src/obsidian/logs';
import type { Shelved } from '../src/obsidian/logs';
import { looseAlmanac, plainCalendar } from '../src/party/calendar';
import type { Calendar } from '../src/party/calendar';
import { setOut } from '../src/party/journey';
import type { State } from '../src/party/journey';
import { dayBox, update } from '../src/party/log';
import type { Entry } from '../src/party/log';
import { lacking } from '../src/party/supplies';
import { calendarIn, changedIn, forget, setCalendar } from '../src/start/worlds';

vi.mock('obsidian', () => ({ Notice: class {}, MarkdownView: class {}, TFile: class { extension = 'md'; basename: string; constructor(public path: string) { this.basename = path.replace(/^.*\/|\.md$/g, ''); } }, normalizePath: (p: string) => p }));
const cal: Calendar = { ...plainCalendar(), era: 'DR', first: { day: 27, month: 0, year: 1492, weekday: 2 } };

describe('the card of a journey', () => {
  const trip = (c: Calendar | undefined, hexes: number, S: Partial<State> = {}) => {
    const almanac = looseAlmanac(); if (c) almanac.set(c); const state = { ...setOut([0, 0]), ...S }, land = new Map(Array.from({ length: 30 }, (_, q): [string, Hex] => [key(q, 0), { q, r: 0, t: 'plains' } as Hex]));
    return travels({ S: state, rules: RULES, L: POINTY, hex: k => land.get(k), pairs: new Set(), icy: () => false, fronts: () => [], almanac }).tripOf(Array.from({ length: hexes + 1 }, (_, q) => [q, 0]));
  };
  it('tells the date of arrival', () => { expect(trip(cal, 2).soon).toBe('Arrive on 27 January'); expect(trip(cal, 2).more).toContain('Arrive on 27 January.'); expect(trip(undefined, 2).soon).toBe('Arrive on day 1'); expect(trip({ ...cal, on: false }, 2).soon).toBe('Arrive on day 1'); });
  it('tells it of long ways and of supplies too, with the names made safe', () => {
    const c = { ...cal, months: cal.months.map((m, i) => i === 1 ? { ...m, name: '<i>Feb' } : m) }, { more } = trip(c, 15, { supplies: { on: true, food: 2, water: 99, mouths: 1 } });
    expect(more).toMatch(/With long rests: \d+ (January|&#60;i&#62;Feb)\./); expect(more).not.toContain('<i>'); expect(more).not.toMatch(/day \d/);
  });
  it('names the day without food as it is told', () => { expect(lacking({ on: true, food: 4, water: 99, mouths: 4 }, 8, 80, n => `the ${n}th`)).toBe('Not enough food from the 2th on.'); });
});

describe('the travel log', () => {
  const rest = (t: number, end: number): Entry => ({ w: t + 1, k: 'rest', t, end, at: [0, 0, 'Mirewood'], name: 'Long rest' }), style = { unit: 'mi' as const, name: (p: any) => p[2], hex: () => '0000' };
  it('has the date under the head of each box, and its headings as ever', () => {
    expect(dayBox(3, [rest(56, 64)], { ...style, calendar: cal })).toEqual(['> [!travel] No travel', '> Friday, 1 February 1492 DR', '> - 08:00 Long rest until 16:00, at Mirewood (0000).']); expect(dayBox(3, [rest(56, 64)], style)).toHaveLength(2);
    expect(dayBox(1, [rest(8, 9)], { ...style, calendar: { ...cal, era: '%%[[x]]' } })[1]).not.toMatch(/%%|\[\[/);
  });
  it('takes a new date into its own boxes, and leaves those of the GM', () => {
    const log = [rest(8, 16), rest(32, 40)], first = update('', log, {}, style), mine = first.note.replace('08:00 Long rest until 16:00', '08:00 A long sleep'), dated = update(mine, log, first.written, { ...style, calendar: cal });
    expect(dated.note).toContain('A long sleep'); expect(dated.note).not.toContain('Wednesday'); expect(dated.note).toContain('## Day 2\n\n> [!travel] No travel\n> Thursday, 28 January 1492 DR\n'); expect(update(dated.note, log, dated.written, { ...style, calendar: cal }).note).toBe(dated.note);
  });
});

describe('notes', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  async function party(c: Calendar | undefined, more: Record<string, unknown> = {}) {
    const { TFile } = await import('obsidian'), file = new (TFile as any)('parties/Gulls.md'), props: Record<string, any> = { id: 'g', side: 'players', hex: '1503', ...more }, on: Record<string, (f?: any) => void> = {}, hear = (k: string, f: () => void) => { on[k] = f; }, now = { c };
    const book: Book = { following: 'g', parties: { g: { path: file.path, noted: '1503', worlds: { 1: { hex: '1503', state: { ...setOut([15, 3]), t: 56 } } } } } }, app = { vault: { on: hear, getMarkdownFiles: () => [file], getFileByPath: (p: string) => p === file.path ? file : null }, workspace: { onLayoutReady: (f: () => void) => f() }, metadataCache: { on: hear, getFileCache: () => ({ frontmatter: props }) }, fileManager: { processFrontMatter: async (_: unknown, f: (p: any) => void) => f(props) } };
    const notes = new PartyNotes({ app, registerEvent() {}, register() {} } as unknown as Plugin, book, () => {}, () => '1', { folder: 'parties', grid: POINTY, lies: () => true, rules: RULES, unit: 'mi', calendar: () => now.c }), pass = () => vi.advanceTimersByTimeAsync(2000); on.resolved(); await pass();
    return { props, set: async (next: Calendar) => { now.c = next; notes.dated(); await pass(); } };
  }
  it('of a party have the date while a calendar is used', async () => { const p = await party(undefined); await p.set(cal); expect(p.props).toMatchObject({ day: 3, date: 'Friday, 1 February 1492 DR' }); await p.set({ ...cal, era: '' }); expect(p.props.date).toBe('Friday, 1 February 1492'); await p.set({ ...cal, on: false }); expect('date' in p.props).toBe(false); expect(p.props.day).toBe(3); });
  it('keep a date of the GM where no calendar was ever used', async () => { const p = await party({ ...cal, on: false }, { date: '2027-01-02' }); await p.set({ ...cal, on: false }); expect(p.props.date).toBe('2027-01-02'); });
  it('of the log follow the calendar of their own world', async () => {
    const { TFile } = await import('obsidian'), files = new Map<string, { file: any; text: string }>(), shelf: Shelved = {}, app = { vault: { on() {}, getFileByPath: (p: string) => files.get(p)?.file ?? null, getAbstractFileByPath: (p: string) => files.get(p)?.file ?? null, getFolderByPath: () => true, getMarkdownFiles: (): any[] => [], create: async (p: string, text: string) => { const file = new (TFile as any)(p); files.set(p, { file, text }); return file; }, read: async (f: any) => files.get(f.path).text, process: async (f: any, how: (s: string) => string) => { files.get(f.path).text = how(files.get(f.path).text); } }, workspace: { getLeavesOfType: (): any[] => [] }, metadataCache: { getFirstLinkpathDest: (): null => null } };
    const logs = new TravelLogs({ app, registerEvent() {}, register() {}, save() {} } as any, shelf, { logging: true, logFolder: 'log', grid: POINTY, unit: 'mi', calendar: w => w === '1' ? cal : { ...cal, on: false } }, () => []), log: Entry[] = [{ w: 1, k: 'rest', t: 8, end: 9, at: [0, 0, 'X'], name: 'Short rest' }];
    logs.wrote('1', 'p', { log }, () => ['A']); logs.wrote('2', 'p', { log }, () => ['B']); await vi.advanceTimersByTimeAsync(900); expect(files.get('log/A.md').text).toContain('> Wednesday, 27 January 1492 DR\n'); expect(files.get('log/B.md').text).not.toContain('January');
  });
});

it('a world of this browser has a calendar of its own, which goes with it', () => {
  expect(calendarIn('a')).toBeUndefined(); setCalendar('a', cal); expect(calendarIn('a')).toEqual(cal); expect(calendarIn('b')).toBeUndefined(); expect(changedIn('a', 'hexcrawl-calendar:a')).toBe('calendar'); expect(changedIn('a', 'hexcrawl-calendar:ab')).toBeNull(); forget('a'); expect(calendarIn('a')).toBeUndefined();
});
