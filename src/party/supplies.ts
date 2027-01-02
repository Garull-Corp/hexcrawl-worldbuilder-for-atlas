// What a party has to eat and drink. It is kept with the journey, so that Undo takes it back with the hour and the place, and both maps use it up by these sums. No DOM.
import type { Roster } from './roster';

/** food, water: in rations, each of which is what one person needs for a day; by both D&D books that is a pound of food, or a gallon of water. mouths: how many people are fed. on: whether any of this is counted. */
export interface Supplies { on: boolean; food: number; water: number; mouths: number }
export const STORES = ['food', 'water'] as const;
export type Store = typeof STORES[number];
/** The most there can be of anything, and the people to feed where nobody is known. */
export const MOST = { store: 99_999, mouths: 999 }, USUAL = 4;

/** The people in the party that is followed, for a new count. */
export const mouthsOf = (roster?: Pick<Roster, 'followed'>) => Math.min(MOST.mouths, (roster?.followed()?.members ?? []).reduce((n, m) => n + m.count, 0)) || USUAL;
/** Counting begins, or goes on with what there was. */
export const begun = (was: Supplies | undefined, mouths: number): Supplies => was ? { ...was, on: true } : { on: true, food: 0, water: 0, mouths };

const tenth = (n: number) => Math.round(n * 10) / 10;
/** What somebody typed in place of a number: another number, or with a sign before it so much more or less. Nothing when it is no number. */
export function typed(text: string, was: number): number | null {
  const s = text.trim().replace(',', '.').replace('−', '-').replace(/^([+-])\s+/, '$1'); if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null; return /^[+-]/.test(s) ? was + Number(s) : Number(s);
}
/** The same supplies with another amount of one thing, as far as there can be so much. People come whole, and there is one at least. */
export const withA = (s: Supplies, what: Store | 'mouths', n: number): Supplies => ({ ...s, [what]: what === 'mouths' ? Math.min(MOST.mouths, Math.max(1, Math.round(n))) : Math.min(MOST.store, Math.max(0, tenth(n))) });

/** The day an hour falls in, from 0, to the minute, as the clock shows it. */
const dayAt = (t: number) => Math.floor(Math.round(t * 60) / 1440);
/** So many midnights lie between these hours. */
export const nights = (from: number, to: number) => Math.max(0, dayAt(to) - dayAt(from));
/** What is left at a later hour: each midnight takes the needs of one day. */
export function after(s: Supplies | undefined, from: number, to: number): Supplies | undefined {
  const need = nights(from, to) * (s?.mouths ?? 0); return !s?.on || !need ? s : { ...s, food: Math.max(0, tenth(s.food - need)), water: Math.max(0, tenth(s.water - need)) };
}
/** The party's clock goes on to that hour: to be said before it does. */
export const consume = (S: { t: number; supplies?: Supplies }, to: number) => { const s = after(S.supplies, S.t, to); if (s !== S.supplies) S.supplies = s; };

/** For how many days there is enough. */
export const daysOf = (s: Supplies, what: Store) => s[what] / s.mouths;
/** How bad it is: 0 while there is enough, 1 with a day's worth or less, 2 with nothing. */
export const want = (s: Supplies, what: Store) => s[what] <= 0 ? 2 : daysOf(s, what) <= 1 ? 1 : 0;
/** The days until one of them runs out, and how bad that is. */
export const least = (s: Supplies) => ({ days: Math.min(...STORES.map(w => daysOf(s, w))), want: Math.max(...STORES.map(w => want(s, w))) });
/** Days as they are shown, in tenths and never more than there are: a day and a half must not read like one. */
export const shownDays = (d: number) => Math.floor(d * 10 + 1e-6) / 10;
export const daysTold = (d: number) => d <= 0 ? 'none left' : d < 1 ? 'less than a day' : `${shownDays(d)} day${shownDays(d) === 1 ? '' : 's'}`;

const upper = (s: string) => s[0].toUpperCase() + s.slice(1), both = (all: string[], and = ' and ') => all.join(and);
/** What the GM is to hear after time has gone by: only what has become worse. */
export function warning(was: Supplies | undefined, now: Supplies | undefined): string {
  if (!now?.on) return ''; const worse = (n: number) => STORES.filter(w => want(now, w) === n && (!was || want(was, w) < n)), out = worse(2), low = worse(1);
  return [out.length && `${upper(both(out))} ${out.length > 1 ? 'have' : 'has'} run out.`, ...['less than a day', 'one more day'].map((long, i) => (at => at.length && `${upper(both(at))} ${at.length > 1 ? 'are' : 'is'} left for ${long}.`)(low.filter(w => +(daysOf(now, w) >= 1) === i)))].filter(Boolean).join(' ');
}
/** What a journey that ends at some hour will lack, with the first day there is not enough for everybody. Nothing where all of it lasts. told: how a day is called. */
export function lacking(s: Supplies | undefined, from: number, to: number, told = (day: number) => `day ${day}`): string {
  if (!s?.on) return ''; const n = nights(from, to), short = STORES.filter(w => s[w] < n * s.mouths), first = (w: Store) => dayAt(from) + 1 + Math.floor(daysOf(s, w)); if (!short.length) return '';
  return short.length > 1 && first('food') === first('water') ? `Not enough food and water from ${told(first('food'))} on.` : upper(both(short.map(w => `not enough ${w} from ${told(first(w))} on`), ', and ')) + '.';
}
