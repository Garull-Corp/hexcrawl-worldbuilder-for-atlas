// The travel log: what the party did, hour by hour, and how that reads in a note. What happened is kept with the journey, so that Undo takes it back with everything else.
// In the note the plugin has one box for each day, and everything outside it is the GM's. A box that was changed by hand is the GM's as well: what comes after it goes into a box of its own. No DOM.
import { clock, hours } from '../map/clock';
import { distance, many, mid, one } from '../map/rules';
import type { Unit } from '../map/rules';
import type { Spot } from '../generator/types';
import { longDate } from './calendar';
import type { Calendar } from './calendar';
import type { Met } from './encounters';
import type { State } from './journey';

/** A hex on the way: its column and row, what the place is called, and 1 if that is a settlement or dungeon in it, and not the region around it. */
export type Place = [q: number, r: number, name: string, site?: 1];
/** w: when it was written down, by the clock of the computer. t, end: the party's hours. go: a hex it went into. by: what it travelled by; pace: where that has one. rest: its name, or nothing where the party only waited. cut: something broke it off. saves, met: as they read. moved: set down there, without any time going by. */
export type Entry = { w: number; t: number } & (
  { k: 'go'; end: number; from: Place; to: Place; by: string; pace?: string; mi: number; sky?: string } |
  { k: 'rest'; end: number; at: Place; name: string; cut?: true; sky?: string } |
  { k: 'saves'; text: string } | { k: 'met'; text: string } | { k: 'moved'; to: Place });
/** What one thing that happened says of itself; the rest is added as it is written down. */
type Told = Entry extends infer E ? E extends Entry ? Omit<E, 'w'> : never : never;

/** Writes down what happens on a journey. Nothing without one: the log is switched off. */
export interface Recorder {
  go(from: Spot, to: Spot, t: number, end: number, by: string, pace: string | undefined, mi: number): void;
  rest(t: number, end: number, name: string, cut: boolean): void;
  saves(text: string): void;
  met(met: Met): void;
  /** The last encounter was rolled anew. */
  again(met: Met): void;
  /** Only once the log has begun: before that, the GM is setting the party down where it is to start. */
  moved(to: Spot): void;
}
const flat = (met: Met) => (met.text ?? '').replace(/%%|<!--|-->/g, '').split(/\s*\n\s*/).map(s => s.replace(/^(?:>\s*)+|\^[\w-]+$/g, '').trim()).filter(Boolean).join(' · ');
/** S: the journey, as it changes. place: what is in a hex. sky: the weather over the party, or nothing while there is none to tell of. */
export function recorder(S: Pick<State, 'q' | 'r' | 't' | 'log'>, place: (q: number, r: number) => Place, sky: () => string): Recorder {
  const add = (e: Told) => { S.log = [...S.log ?? [], { w: Date.now(), ...e }]; }, over = () => { const s = sky(); return s ? { sky: s } : {}; };
  return {
    go(from, to, t, end, by, pace, mi) { add({ k: 'go', t, end, from: place(...from), to: place(...to), by, ...pace && { pace }, mi, ...over() }); },
    rest(t, end, name, cut) { add({ k: 'rest', t, end, at: place(S.q, S.r), name, ...cut && { cut: true as const }, ...over() }); },
    saves(text) { add({ k: 'saves', t: S.t, text }); },
    met(met) { add({ k: 'met', t: met.t, text: flat(met) }); },
    again(met) { const i = S.log?.findLastIndex(e => e.k === 'met') ?? -1; if (i >= 0 && S.log[i].t === met.t) S.log = S.log.map((e, n) => n === i ? { w: Date.now(), k: 'met', t: met.t, text: flat(met) } : e); },
    moved(to) { if (S.log?.length) add({ k: 'moved', t: S.t, to: place(...to) }); },
  };
}

/* ---------- how it reads ---------- */
/** name, hex: the name or the number of a place as it is to stand there, with a link where there is a note to link to. calendar: the one whose dates stand with the days, if any. */
export interface Style { unit: Unit; name: (at: Place) => string; hex: (at: Place) => string; calendar?: Calendar }
export const dayOf = (e: Entry) => clock(e.t).day;
const HOUR = (t: number, day: number) => { const c = clock(t); return c.day === day ? c.time : `${c.time} on day ${c.day}`; };
const unique = (all: string[]) => [...new Set(all)];

/** The box of one day, line by line and without the last one, which tells the plugin that it is its own. */
export function dayBox(day: number, all: Entry[], { unit, name, hex, calendar }: Style): string[] {
  const lines: string[] = [], put = (t: number, text: string) => lines.push(`> - ${clock(t).time} ${text}`), full = (p: Place) => p[2] ? `${name(p)} (${hex(p)})` : `hex ${hex(p)}`, far = (mi: number) => distance(unit, +mi.toFixed(2));
  for (let i = 0; i < all.length; i++) {
    const e = all[i];
    if (e.k === 'go') {
      const way = [e]; for (let n = all[i + 1]; n?.k === 'go' && n.by === e.by && n.pace === e.pace && Math.abs(n.t - way.at(-1).end) < .01 && n.from[0] === way.at(-1).to[0] && n.from[1] === way.at(-1).to[1]; n = all[++i + 1]) way.push(n);
      // A region is named where the party comes into it, a settlement or dungeon always.
      let last = e.from[2]; const last1 = way.at(-1), passed = way.slice(0, -1).map(({ to }) => { const told = to[3] || to[2] !== last; last = to[2]; return told ? full(to) : hex(to); });
      const skies = unique(way.map(w => w.sky).filter(Boolean)), bad = skies.filter(s => s !== 'Clear');
      put(e.t, `${full(e.from)} to ${full(last1.to)}${passed.length ? ` through ${passed.join(', ')}` : ''}. ${far(way.reduce((n, w) => n + w.mi, 0))}, ${mid(e.by)}${e.pace ? `, ${e.pace.toLowerCase()} pace` : ''}${last1.end > e.t ? `, until ${HOUR(last1.end, day)}` : ''}.${bad.length ? ` ${bad.join(', then ')}.` : ''}`);
    } else if (e.k === 'rest') put(e.t, `${e.name || 'Waited'}${e.cut ? ', broken off at' : ' until'} ${HOUR(e.end, day)}${e.name ? '' : ` (${hours(Math.round((e.end - e.t) * 60) / 60)})`}, ${e.at[3] ? 'in' : 'at'} ${full(e.at)}.${e.sky && e.sky !== 'Clear' ? ` ${e.sky}.` : ''}`);
    else if (e.k === 'met') put(e.t, e.text ? `Encounter: ${e.text}` : 'An encounter.');
    else if (e.k === 'saves') put(e.t, `${e.text}.`);
    else if (all[i + 1]?.k !== 'moved') put(e.t, `Moved to ${full(e.to)}, time not counted.`); // of several moves in a row, where the party ended up
  }
  const gone = all.flatMap(e => e.k === 'go' ? [e] : []), skies = unique(all.flatMap(e => 'sky' in e && e.sky ? [e.sky] : []));
  return [`> [!travel] ${[gone.length ? `${far(gone.reduce((n, e) => n + e.mi, 0))}, ${gone.length} hex${gone.length > 1 ? 'es' : ''}` : 'No travel', skies.join(', ').toLowerCase()].filter(Boolean).join('. ').replace(/\. ./, s => s.toUpperCase())}`, ...calendar ? [`> ${longDate(calendar, day).replace(/[[\]%<>|`*]/g, ' ')}`] : [], ...lines];
}
/** The saves a party has made before it went on. from: how many it had made already. */
export const savesLine = (n: number, check: string, target: string, dc: number, last: number) => `${n > 1 ? `${n} ${many(check)}` : one(check).replace(/^./, c => c.toUpperCase())}, ${target} ${dc}${last > dc ? ` to ${last}` : ''}`;

/* ---------- the note ---------- */
/** Until when each day is written, by the clock of the computer: a day that is missing from the note, though it was written, was taken out by the GM. */
export type Written = Record<string, number>;
// What a link shows counts, not where it leads: Obsidian changes that itself when a note is renamed.
const bare = (s: string) => s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[[^\]]*\]\]/g, '[[]]').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'), links = (s: string) => s.match(/\[\[|\]\(/g)?.length ?? 0;
const sum = (lines: string[]) => { let h = 5381; for (const c of bare(lines.map(l => l.trimEnd()).join('\n'))) h = h * 33 + c.codePointAt(0) | 0; return (h >>> 0).toString(36); };
const signed = (day: number, upto: number, lines: string[]) => [...lines, `> %%travel ${day} ${upto.toString(36)} ${sum(lines)}%%`];
const SIGN = /%%travel (\d+) ([0-9a-z]+) ([0-9a-z]+)%%/, DAY = /^## Day (\d+)(?!\d)/, HEAD = /^#{1,2}(?:\s|$)/;

interface Box { from: number; to: number; day: number; upto: number; ours: boolean }
/** What there is of the log in a note. days: for each its heading or, where the GM has changed that, its first box. */
function read(lines: string[]) {
  const boxes: Box[] = [], days: { day: number; from: number; to: number; plain: boolean }[] = [], cuts: number[] = []; let fence = '', i = 0;
  if (lines[0] === '---') { const end = lines.indexOf('---', 1); if (end > 0) i = end + 1; } const top = i;
  for (; i < lines.length; i++) {
    const code = /^\s*(`{3,}|~{3,})(.*)$/.exec(lines[i]); if (code && (!fence || code[1].startsWith(fence) && !code[2].trim())) { fence = fence ? '' : code[1]; continue; } if (fence) continue;
    if (HEAD.test(lines[i])) { cuts.push(i); const d = DAY.exec(lines[i]); if (d) days.push({ day: +d[1], from: i, to: 0, plain: lines[i].trimEnd() === d[0] }); continue; }
    if (!lines[i].startsWith('>')) continue; const from = i; while (i + 1 < lines.length && lines[i + 1].startsWith('>')) i++;
    const part = lines.slice(from, i + 1), at = part.findLastIndex(l => SIGN.test(l)); if (at < 0) continue; const [, day, upto, is] = SIGN.exec(part[at]);
    boxes.push({ from, to: i + 1, day: +day, upto: parseInt(upto, 36), ours: at === part.length - 1 && part[at] === `> %%travel ${day} ${upto} ${is}%%` && sum(part.slice(0, at)) === is });
  }
  const end = (from: number) => cuts.find(c => c > from) ?? lines.length;
  for (const b of boxes) if (!days.some(d => d.day === b.day)) days.push({ day: b.day, from: cuts.findLast(c => c < b.from) ?? b.from, to: 0, plain: false });
  for (const d of days) d.to = end(d.from); return { boxes, days, top };
}

/** Brings a note in line with a journey. written: what came of it the last time. Changes the plugin's own boxes, adds those that are missing, and takes out days that were undone. Everything else stays letter for letter. */
export function update(note: string, log: Entry[], written: Written, style: Style): { note: string; written: Written } {
  const eol = note.includes('\r\n') ? '\r\n' : '\n', lines = note.split(/\r?\n/), now: Written = {}, byDay = new Map<number, Entry[]>(); for (const e of log) { const d = dayOf(e); byDay.set(d, [...byDay.get(d) ?? [], e]); }
  const first = read(lines), all = new Set([...byDay.keys(), ...first.boxes.filter(b => b.ours).map(b => b.day), ...Object.keys(written).map(Number)]); let changed = false;
  for (const day of [...all].sort((a, b) => a - b)) {
    const { boxes, days, top } = read(lines), mine = boxes.filter(b => b.day === day), own = mine.findLast(b => b.ours), theirs = mine.filter(b => !b.ours), had = byDay.get(day) ?? [], part = days.find(d => d.day === day), put = (from: number, to: number, more: string[]) => { lines.splice(from, to - from, ...more); changed = true; };
    const until = Math.max(0, ...theirs.map(b => b.upto), own ? 0 : written[day] ?? 0), left = had.filter(e => e.w > until); if (had.length) now[day] = Math.max(written[day] ?? 0, ...had.map(e => e.w));
    if (own) {
      if (left.length) { const body = dayBox(day, left, style), was = lines.slice(own.from, own.to - 1); if (bare(was.join('\n')) !== bare(body.join('\n')) || links(was.join('\n')) < links(body.join('\n'))) put(own.from, own.to, signed(day, left.reduce((n, e) => Math.max(n, e.w), 0), body)); continue; }
      // Undone. The heading goes too, if the plugin made it and nobody has written anything under it.
      const bareDay = part.plain && !lines.slice(part.from + 1, part.to).some((l, i) => l.trim() && (part.from + 1 + i < own.from || part.from + 1 + i >= own.to));
      if (bareDay) put(part.from, part.to, []); else put(own.from, own.to + (lines[own.to] === '' && (own.from === 0 || lines[own.from - 1] === '') ? 1 : 0), []); continue;
    }
    if (!left.length) continue; const box = signed(day, left.reduce((n, e) => Math.max(n, e.w), 0), dayBox(day, left, style)), space = (at: number, what: string[]) => put(at, at, [...at > top && lines[at - 1]?.trim() ? [''] : [], ...what, ...lines[at]?.trim() ? [''] : []]);
    if (part) { space(theirs.at(-1)?.to ?? part.from + 1, box); continue; }
    const before = days.filter(d => d.day < day).sort((a, b) => a.day - b.day).at(-1), after = days.filter(d => d.day > day).sort((a, b) => a.day - b.day)[0], at = before?.to ?? after?.from ?? lines.length;
    const end = at === lines.length && lines.at(-1) === '' ? at - 1 : at; space(end, [`## Day ${day}`, '', ...box, ...end === lines.length ? [''] : []]);
  }
  return { note: changed ? lines.join(eol) : note, written: now };
}
