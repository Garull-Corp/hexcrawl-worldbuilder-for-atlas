// The parties, which somebody other than the map keeps: in Obsidian, one note each. The players' party is one of them, and a band of monsters roaming the land is another.
import type { Spot } from '../generator/types';
import type { Journey, State } from './journey';

export type Side = 'players' | 'monsters';
export interface Member { link: string; name: string; count: number; /** What is shown of its note: by the book class and level, or challenge rating; armor class, hit points. */ about: string; picture: string }
export interface Party { id: string; name: string; side: Side; at: Spot | null; members: Member[] }
export interface Creature { link: string; name: string; about: string; picture: string }

export interface Roster {
  /** Where their notes are. */
  readonly folder: string;
  parties(): Party[];
  /** The party the map travels with, or null while there is none. */
  followed(): Party | null;
  /** afresh: the journey it sets out on, if it has none yet. */
  follow(id: string | null, afresh?: State): void;
  /** The followed party's journey. */
  journey(): Journey;
  /** A new party in a hex. Players have a journey to go on from. carries: it takes over that of this party, its Atlas scene included; '' is the journey of none. */
  add(name: string, side: Side, at: Spot, state: State | null, carries?: string): Promise<string>;
  /** Sets a party down in a hex. Says why when it cannot be there. */
  move(id: string, at: Spot): string | null;
  /** So many more of a creature, or fewer. */
  enlist(id: string, link: string, name: string, by: number): Promise<void>;
  search(words: string, side: Side): Creature[];
  /** What to say when that finds nobody. */
  readonly nobody: string;
  /** Opens a party's note, or a member's. */
  open(id: string, link?: string): void;
  watch(heard: () => void): () => void;
}

/** Another party in the same land, at the same hour, that has explored nothing yet, has no skis and no supplies, and sails with a crew. */
export const afresh = (s: State, at: Spot | null): State => ({ ...s, ...(at && { q: at[0], r: at[1] }), seen: [], miles: 0, walked: 0, rested: s.t, pushed: 0, still: s.t, mode: 'foot', pace: 1, skis: undefined, crew: undefined, supplies: undefined });

/* ---------- how a note lists its members: "[[characters/Gibbs|Gibbs]]", "[[goblin-warrior|Goblin Warrior ×3]]" ---------- */
export interface Entry { link: string; name: string; count: number }
const COUNT = /(?:\s+x|\s*×)\s*(\d{1,4})\s*$/i;
/** Reads one, also as somebody may write it by hand: with the number behind the link, or without a link. */
export function entryOf(line: unknown): Entry | null {
  const text = String(line ?? '').trim(), m = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/.exec(text), link = m ? m[1].trim() : ''; let name = m ? (m[2] ?? '').trim() : text; if (!text) return null;
  const n = COUNT.exec(name) || (m && COUNT.exec(text)); name = name.replace(COUNT, '') || link.replace(/#.*/, '').split('/').pop();
  return { link: link.replace(/#.*/, ''), name, count: Math.max(1, n ? +n[1] : 1) };
}
export const lineOf = ({ link, name, count }: Entry) => { const t = name + (count > 1 ? ` ×${count}` : ''); return !link ? t : t === link ? `[[${link}]]` : `[[${link}|${t}]]`; };
/** "Gibbs, Gabriela Santana and 3 more" */
export function company(members: { name: string; count: number }[]) {
  const all = members.map(m => m.count > 1 ? `${m.count} × ${m.name}` : m.name); if (!all.length) return 'Nobody yet'; if (all.length > 3) all.splice(2, all.length, `${all.length - 2} more`);
  return all.length > 1 ? all.slice(0, -1).join(', ') + ' and ' + all.at(-1) : all[0];
}
