// Notes that belong to a hex, and the markers they put on the map. Whoever keeps the notes says what they hold: in Obsidian, any note with a hex among its properties.
// Everything here is the GM's, except what two functions give out: shownOn(), the markers players may see, and the players' half of halves().
import { key } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import type { Spot } from '../generator/types';

/** The markers: what each is called, and its drawing as strokes on a square of 24. */
export const SIGNS = {
  note: ['Note', 'M7 4h7l4 4v12H7zM14 4v4h4M10 12h5M10 16h5'],
  settlement: ['Settlement', 'M4 20v-8l5-4 5 4v8zM14 11l2-1.500 4 3V20h-6M9 20v-4'],
  camp: ['Camp', 'M12 6L4 20h16zM12 6l-1.500-2.500M12 6l1.500-2.500M12 13l-3 7M12 13l3 7'],
  ruins: ['Ruins', 'M3 20h18M5 20V9h4v11M4 9V6h6v3M15 20v-6l2-2 2 1v7'],
  cave: ['Cave', 'M3 20C4 10 8 5 12 5s8 5 9 15zM9 20c0-5 1-7 3-7s3 2 3 7'],
  lair: ['Lair', 'M7 4c0 6-1 11-3 15M13 4c0 6-1 11-3 16M19 4c0 6-1 11-3 16'],
  shrine: ['Shrine', 'M4 9l8-5 8 5zM6 9v9M12 9v9M18 9v9M4 20h16'],
  tower: ['Tower', 'M8 20l1-10h6l1 10zM7 10V5h2v2h2V5h2v2h2V5h2v5zM12 20v-4'],
  treasure: ['Treasure', 'M4 11c0-4 2-5 4-5h8c2 0 4 1 4 5v8H4zM4 12h16M12 10.500v4'],
  quest: ['Quest', 'M12 4v10M12 18.500v1'],
  danger: ['Danger', 'M12 4c-4.500 0-7 3-7 6.500 0 2.300 1 3.700 2.500 4.700V19h9v-3.800c1.500-1 2.500-2.400 2.500-4.700C19 7 16.500 4 12 4zM9 10.500v1M15 10.500v1M10.500 19v-2M13.500 19v-2'],
  secret: ['Secret', 'M3 12c2.500-4 5.500-6 9-6s6.500 2 9 6c-2.500 4-5.500 6-9 6s-6.500-2-9-6zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4'],
} as const;
export type Sign = keyof typeof SIGNS;
/** sign: null for a note that wants no marker. shown: players see the marker, once the hex is explored. */
export interface HexNote { id: string; name: string; at: Spot; sign: Sign | null; shown: boolean }
export interface Found { id: string; name: string; about: string }

export interface HexNotes {
  /** All of them, those of a hex always in the same order. */
  notes(): HexNote[];
  /** Fills in what a note holds for the players and for the GM alone; what it holds nothing for stays empty. Gives what clears up behind it. */
  render(id: string, players: HTMLElement, gm: HTMLElement): Promise<() => void>;
  search(words: string, at: Spot): Found[];
  link(id: string, at: Spot): Promise<void>;
  unlink(id: string): Promise<void>;
  mark(id: string, sign: Sign | null): Promise<void>;
  show(id: string, on: boolean): Promise<void>;
  /** A new note for a hex. */
  add(name: string, at: Spot): Promise<void>;
  open(id: string): void;
  watch(heard: () => void): () => void;
}

/** What a note says of its marker. Without a word it is a plain one, so that the hex can be found again. */
export const signOf = (v: unknown): Sign | null => { if (v === false) return null; const s = String(v ?? '').trim().toLowerCase(); return s === 'none' ? null : Object.hasOwn(SIGNS, s) ? s as Sign : 'note'; };

/** The markers players may see: those the GM has shown, on explored hexes. Only the drawing and its place, for the name of a note can give it away. */
export function shownOn(notes: HexNote[], seen: Set<string>) {
  const full = new Map<string, number>(); return notes.filter(n => n.shown === true && n.sign && seen.has(key(...n.at))).map(n => { const k = key(...n.at), i = full.get(k) ?? 0; full.set(k, i + 1); return { at: n.at, sign: n.sign, i }; });
}
/** The same in one string, which changes when the players' picture must. Empty without any, as it was before there were markers. */
export const shownAs = (L: Lattice, list: ReturnType<typeof shownOn>) => list.length ? '|' + list.map(m => L.num(...m.at) + m.sign).join() : '';
/** Where a hex's i-th marker stands on the map, from its middle, with north at the top: in rows of four, clear of the party and of a town's name. */
export const markAt = (i: number): [number, number] => [27 - i % 4 * 18, 14 + Math.floor(i / 4) * 18];

/* ---------- which part of a note is whose ---------- */
const PLAYERS = /^ {0,3}>\s*\[!players?(?:\|[^\]]*)?\][+-]?/i, GM = /^\s*>\s*\[!(?:gm|dm)\b/i, QUOTE = /^ {0,3}> ?/;
/** Cuts a note in two. The players' half is what stands in "> [!players]" callouts and no more: a line that has lost its ">" is the GM's again, and so are a [!gm] callout inside one, comments, and callouts shown as code. */
export function halves(text: string): { players: string; gm: string } {
  const lines = text.replace(/\r\n?/g, '\n').replace(/^---\n(?:[\s\S]*?\n)?---(?:\n|$)/, '').replace(/%%[\s\S]*?(?:%%|$)|<!--[\s\S]*?(?:-->|$)/g, '').split('\n'), players: string[] = [], gm: string[] = []; let fence = '';
  for (let i = 0; i < lines.length; i++) {
    const code = /^\s*(`{3,}|~{3,})(.*)$/.exec(lines[i]); if (code && (!fence || code[1].startsWith(fence) && !code[2].trim())) fence = fence ? '' : code[1];
    if (fence || !PLAYERS.test(lines[i]) || i && QUOTE.test(lines[i - 1])) { gm.push(lines[i]); continue; } // inside another quote it is no callout
    if (players.length) players.push(''); let secret = false;
    while (++i < lines.length && QUOTE.test(lines[i])) { const line = lines[i].replace(QUOTE, ''); if (GM.test(line)) { secret = true; gm.push(''); } else if (secret && !QUOTE.test(line)) { secret = false; gm.push(''); } (secret ? gm : players).push(line); }
    i--; gm.push('');
  }
  return { players: players.join('\n').trim(), gm: gm.join('\n').trim() };
}
