// Random encounters: when the party meets something, and what the GM's own tables say it is. Whoever keeps the tables reads them: in Obsidian they stand in notes, or are folders of Atlas's encounters.
// All of it is the GM's. None of it is handed to anything that players see.
import type { Spot } from '../generator/types';
import { camped, idled } from '../map/clock';
import type { Walk } from '../map/clock';
import { LANDS, RULES } from '../map/rules';
import type { LandKind, Rules } from '../map/rules';

/** Where a table counts: over one terrain, or wherever there is none for the terrain. */
export type Ground = LandKind | 'any';
export const GROUNDS = { any: 'Any terrain', ...LANDS } as Record<Ground, string>;
/** by: a chance every so many hours of the party's clock, or in each hex it enters and once in a long rest. chance: in a hundred. */
export interface Checks { on: boolean; by: 'watch' | 'hex'; every: number; chance: number }
/** What the GM has set. tables: a link for each terrain, by day and by night. names: what an encounter of Atlas's must have in its name, where a whole folder is linked. */
export interface Choice extends Checks { names: string; tables: Record<Ground, { day: string; night: string }> }
export const REACH = { every: [.5, 168], chance: [1, 100] } as const;

type Typing = Record<'on' | 'by' | 'names' | 'every' | 'chance', unknown> & { tables: Record<string, { day?: unknown; night?: unknown } | undefined> };
/** What was saved, with whatever is missing or makes no sense as it is at first. 15 in 100 is 18 or more on a d20, as the 2014 book has it; it says every 4 to 8 hours. */
export function choiceOf(saved: unknown): Choice {
  const s = (saved && typeof saved === 'object' ? saved : {}) as { [K in keyof Typing]?: Typing[K] }, num = (k: keyof typeof REACH, or: number) => typeof s[k] === 'number' && s[k] >= REACH[k][0] && s[k] <= REACH[k][1] ? s[k] : or, text = (v: unknown) => typeof v === 'string' ? v : '';
  return { on: s.on === true, by: s.by === 'hex' ? 'hex' : 'watch', every: num('every', 4), chance: num('chance', 15), names: text(s.names), tables: Object.fromEntries(Object.keys(GROUNDS).map(k => [k, { day: text(s.tables?.[k]?.day), night: text(s.tables?.[k]?.night) }])) as Choice['tables'] };
}
/** The table for a terrain by day or by night. One for the night comes before one for the day, and that before any of no terrain. */
export const tableFor = ({ tables }: Pick<Choice, 'tables'>, kind: LandKind, night: boolean) => [tables[kind], tables.any].flatMap(t => night ? [t.night, t.day] : [t.day]).find(Boolean) ?? '';

/* ---------- when ---------- */
type Dice = () => number;
const struck = (c: Checks, dice: Dice) => dice() * 100 < c.chance;
/** The checks due after one time and up to another: they fall on the clock, at 0, 4, 8 and so on, so that short stretches ask for no more of them than long ones. */
export function due(from: number, to: number, every: number) { const out: number[] = []; for (let k = Math.floor(from / every + 1e-6) + 1; k * every <= to + 1e-6; k++) out.push(k * every); return out; }
/** Whether something is met on the way into a hex. */
export const metOnWay = (c: Checks, from: number, to: number, dice: Dice = Math.random) => c.by === 'hex' ? struck(c, dice) : due(from, to, c.every).some(() => struck(c, dice));
/** When something is met while the party rests or waits, if at all. By the hex, that is once in each long rest there is time for, at any hour of it. last: when it last met something; a rest that was broken off by that is not asked again. */
export function metAtRest(c: Checks, from: Walk, to: Walk, r: Rules = RULES, last = -Infinity, dice: Dice = Math.random): number | null {
  if (c.by === 'watch') return due(from.t, to.t, c.every).find(() => struck(c, dice)) ?? null;
  for (let at = from; ;) {
    const next = camped(at, r), began = next.t - r.long; if (next.t > to.t + 1e-6) return null;
    if (next.t > at.t && last <= began + 1e-6 && struck(c, dice)) { const a = Math.max(at.t, began); return a + dice() * (next.t - a); } at = next;
  }
}

/** A rest or a wait up to this point, as far as the party gets: an encounter breaks it off at its hour. left: the hours that are then still to go. checks: none where nothing can be met. */
export function stay(from: Walk & { met?: Met }, goal: Walk, checks: Checks | null, r: Rules = RULES, dice: Dice = Math.random): { to: Walk; met: boolean; left: number } {
  const at = checks ? metAtRest(checks, from, goal, r, from.met?.t, dice) : null, to = at == null || at > goal.t - 1e-6 ? goal : idled(from, at - from.t, r); return { to, met: at != null, left: goal.t - to.t };
}
/** What there is still to do of it. */
export const rest = (left: number, long: boolean): Onward | null => left < .01 ? null : long ? { long: true } : { hours: left };

/* ---------- what ---------- */
/** What a table gave. text: in Markdown, with its dice rolled. from: the note it stands in, by which its links are found. fault: why there is none. atlas: the encounter in Atlas, by its id. */
export interface Rolled { text?: string; from?: string; atlas?: string; fault?: string }
/** What was broken off: a journey, a long rest, or so many hours of waiting. */
export type Onward = { to: Spot; rests: boolean } | { long: true } | { hours: number };
/** An encounter, as it is kept with the journey. gone: the GM is done with it. */
export interface Met extends Rolled { kind: LandKind; night: boolean; at: Spot; t: number; on?: Onward; gone?: true }

/** The tables, as whoever keeps them hands them to the map. */
export interface Encounters {
  readonly checks: Checks;
  /** Never fails: what went wrong is what it gives. */
  roll(kind: LandKind, night: boolean): Promise<Rolled>;
  /** Writes it down. Gives what clears up behind it. */
  render(met: Rolled, el: HTMLElement): Promise<() => void>;
  /** Whether Atlas can show it, and has it do so. */
  shows(met: Rolled): boolean;
  show(met: Rolled): void;
  /** The page of a book that it names, if that book is in the vault. link: to its PDF, and page: as it is printed there. */
  book(met: Rolled): Promise<Cited | null>;
  /** Follows a link that nothing else has followed. */
  open(link: string, from?: string): void;
}
export interface Cited { link: string; page: string; name: string }

const plain = (s: string) => s.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The first of these books that a text names with a page, as in "Heliana's Guide to Monster Hunting, p. 33". books: the names of their files, which may end in a version. */
export function citedIn(text: string, books: string[]): { book: number; page: string } | null {
  const names = books.flatMap((b, book) => { const n = b.replace(/[\s_-]*(?:v\d[\d.]*|\d+\.[\d.]+)$/i, ''); return [...new Set([n, n.split(' - ').at(-1)].map(plain))].filter(Boolean).map(name => ({ name, book })); }).sort((a, b) => b.name.length - a.name.length);
  for (const m of text.matchAll(/[\s,(]+(?:pp?\.|pages?)\s*(\d{1,4})(?!\d)/gi)) { const before = ' ' + plain(text.slice(0, m.index)), hit = names.find(n => before.endsWith(' ' + n.name)); if (hit) return { book: hit.book, page: m[1] }; }
  return null;
}

const die = (n: number, dice: Dice) => 1 + Math.min(n - 1, Math.floor(dice() * n));
/** Rolls the dice in a text and writes what came up behind them: "2d6 (7) kobolds". Not those in links, addresses and code. A die without a number before it is only spoken of. */
export function rollIn(text: string, dice: Dice = Math.random) {
  return text.replace(/`[^`]*`|\[\[[^\]]*\]\]|\]\([^)]*\)|https?:\/\/\S+|<[^>]*>|(?<![\w.])(\d{1,3})d(\d{1,4})(?:(\s*)([+\-−–×*])(\s*)(\d{1,5})(?![\dd]))?(?!\w)/gi, (all, n?: string, sides?: string, _a?: string, sign?: string, _b?: string, by?: string) => {
    if (!n || !+n || !+sides) return all; let sum = 0; for (let i = 0; i < +n; i++) sum += die(+sides, dice);
    if (by) sum = sign === '+' ? sum + +by : /[×*]/.test(sign) ? sum * +by : Math.max(0, sum - +by); return `${all} (${sum})`;
  });
}

/** Where a link points: a note or folder, and in a note a heading, or several one under the other, or a block. "[[note^block]]", as the Dice Roller writes it, is one as well. */
export interface Aim { path: string; heads: string[]; block: string }
export function aimOf(link: string): Aim | null {
  const s = (/\[\[([^\]]+)\]\]/.exec(link)?.[1] ?? link).replace(/\\?\|.*$/, '').trim(), m = /^([^#^]*)(?:#?\^([\w-]+)\s*|#(.*))?$/.exec(s); if (!m) return null; const path = m[1].trim().replace(/^\/+|\/+$/g, '');
  return path ? { path, heads: (m[3] ?? '').split('#').map(h => h.trim()).filter(Boolean), block: m[2] ?? '' } : null;
}
/** The same link again, to another path. */
export const linkTo = ({ heads, block }: Pick<Aim, 'heads' | 'block'>, path: string) => `[[${path.replace(/\.md$/i, '')}${block ? '#^' + block : heads.map(h => '#' + h).join('')}]]`;
/** A heading as a link can hold it. */
export const headed = (h: string) => h.replace(/[#|^[\]\\%:]/g, ' ').replace(/\s+/g, ' ').trim();

/** A table of a note: its first row, and the others, each cut into its cells. */
export interface Table { head: string[]; rows: string[][] }
const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/(?<!\\)\|\s*$/, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
const RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
/** The table a link means: the one with that block's name, the first under that heading, or the first of the note. Also one in a callout. */
export function tableIn(note: string, { heads, block }: Pick<Aim, 'heads' | 'block'>): Table | null {
  const lines = note.replace(/\r\n?/g, '\n').replace(/^---\n(?:[\s\S]*?\n)?---(?:\n|$)/, '').split('\n').map(l => l.replace(/^(?:\s*>)+ ?/, '')), want = heads.map(h => headed(h).toLowerCase()); let fence = '', found = 0, depth = 0;
  for (let i = 0; i < lines.length; i++) {
    const code = /^\s*(`{3,}|~{3,})/.exec(lines[i])?.[1]; if (code && (!fence || code.startsWith(fence))) { fence = fence ? '' : code; continue; } if (fence) continue;
    const h = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(lines[i]);
    if (h) { if (found && h[1].length <= depth) { if (found === want.length) return null; found = depth = 0; } if (found < want.length && headed(h[2]).toLowerCase() === want[found]) { found++; depth = h[1].length; } continue; }
    if (!lines[i].includes('|') || !lines[i + 1]?.includes('|') || !RULE.test(lines[i + 1])) continue;
    const head = cells(lines[i]), rows: string[][] = []; let end = i + 2; for (; end < lines.length && lines[end].includes('|'); end++) { const row = cells(lines[end]); if (row.some(Boolean)) rows.push(row); }
    let next = end; while (next < lines.length && !lines[next].trim()) next++; const name = /^\s*\^([\w-]+)\s*$/.exec(lines[next] ?? '')?.[1];
    if (block ? name?.toLowerCase() === block.toLowerCase() : found === want.length) return { head, rows }; i = end - 1;
  }
  return null;
}
/** How likely each row is, where the first column says so: "1", "2-5", "96–00". Null where it does not, and all are alike. */
export function oddsOf({ rows }: Table): number[] | null {
  if (!rows.length || rows.some(r => r.length < 2)) return null; const full = (s: string) => /^0+$/.test(s) ? 10 ** s.length : +s, out: number[] = [];
  for (const [first] of rows) { const m = /^[*_\s]*(\d{1,4})\s*(?:(?:-|–|—|−|to)\s*(\d{1,4}))?[*_\s]*$/.exec(first); if (!m) return null; const a = m[2] && /^0+$/.test(m[1]) ? 0 : full(m[1]), b = m[2] ? full(m[2]) : a; if (b < a) return null; out.push(b - a + 1); }
  return out;
}
/** Rolls on a table. A row with more to say than one thing says each on a line of its own, by the name of its column. */
export function pick(table: Table, dice: Dice = Math.random): string {
  const odds = oddsOf(table), { head, rows } = table; let at = dice() * (odds ? odds.reduce((a, b) => a + b) : rows.length), i = 0; if (odds) while (i < rows.length - 1 && at >= odds[i]) at -= odds[i++]; else i = Math.min(rows.length - 1, Math.floor(at));
  const said = rows[i].map((cell, k) => [head[k] ?? '', cell]).slice(odds ? 1 : 0).filter(c => c[1]); return rollIn(said.map(([name, cell], k) => k && name ? `**${name}:** ${cell}` : cell).join('\n\n'), dice);
}
/** Whether a name has these words in it, each as a whole: "APL 1" is not in "APL 12". */
export function named(name: string, words: string) {
  const esc = words.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); return !esc || new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'iu').test(name);
}
