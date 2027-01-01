// The party's clock, in hours since the start of its first day, and the days and nights it runs through.
import { hash } from '../generator/hex';
import { RULES, mid, one } from './rules';

export const clock = (t: number) => { const m = Math.round((t % 24) * 60), d = Math.floor(t / 24) + (m === 1440 ? 2 : 1); return { day: d, time: `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }; };
export const spell = (h: number) => { const m = Math.round(h * 60), a = Math.floor(m / 60), b = m % 60; return (a ? a + ' h' : '') + (a && b ? ' ' : '') + (b || !a ? b + ' min' : ''); };
/** The same in words, where it is a round number of hours. */
export const hours = (h: number) => Number.isInteger(h) ? `${h} hour${h === 1 ? '' : 's'}` : spell(h);

/** When it grows light and dark on a day, counted from 0, as an hour of that day. */
export interface Hours { sunup: (day: number) => number; sundown: (day: number) => number }

/** Every day has its own hours: light comes between 5 and 6, and it is dark again between 21 and 22. sky: the party's seed, which makes them its own. */
export const daylight = (sky: number): Hours => ({ sunup: day => 5 + Math.floor(hash(day, sky, 71) * 60) / 60, sundown: day => 21 + Math.floor(hash(day, sky, 72) * 60) / 60 });

/** The day or the night that t falls in: when it began, when it ends, and how much of it has gone by, from 0 to 1. */
export function spanAt(t: number, { sunup, sundown }: Hours) {
  const d = Math.floor(t / 24), up = d * 24 + sunup(d), down = d * 24 + sundown(d), night = t < up || t >= down;
  const from = !night ? up : t < up ? (d - 1) * 24 + sundown(d - 1) : down, to = !night ? down : t < up ? up : (d + 1) * 24 + sunup(d + 1);
  return { night, from, to, gone: (t - from) / (to - from) };
}

/** How far a party is into its day: the clock, the hours travelled since its last long rest, when that rest ended, how many hours past a day of travel it has made saves for, and since when it has not travelled, which is now if nothing is said. */
export interface Walk { t: number; walked: number; rested: number; pushed: number; still?: number }
/** What the stamina bar shows: 1 after a long rest, 0 when the party is worn out. A stretch once begun is finished, so a party may walk a little past the end of it. */
export const stamina = (w: { walked: number }, r = RULES) => Math.min(1, Math.max(0, 1 - w.walked / r.day));
export const worn = (w: { walked: number }, r = RULES) => r.tired !== 'never' && w.walked > r.day - .01;
/** By the book a long rest takes 8 hours without travel, and cannot begin until 16 hours after the last one ended: until then the party waits. Hours it has already sat still count, so the rest may have begun before now. The GM may let it rest at any time. */
export const restFrom = (w: Walk, r = RULES) => { const still = w.still ?? w.t; return r.gap ? Math.max(still, w.rested + r.gap) : still; };
export const camped = (w: Walk, r = RULES): Walk => { const t = Math.max(w.t, restFrom(w, r) + r.long); return { t, walked: 0, rested: t, pushed: 0, still: t }; };
/** What a long rest would take from now on, for whoever points at its button. */
export function longTold(w: Walk, r = RULES) {
  const left = camped(w, r).t - w.t, name = mid(r.longName), long = one(name); if (w.t <= w.rested + r.gap - .01) return `${long[0].toUpperCase()}${long.slice(1)} can begin ${hours(r.gap)} after the last one ended. The party waits until then, and sleeps ${hours(r.long)}`;
  return left > r.long - .01 ? hours(r.long) : `${spell(left)} more: the party has already been resting`;
}
/** So many hours go by without travel: the party waits, or a crew sails it. It has every long rest there is time for, and what is left over counts towards the next. */
export function idled({ t, walked, rested, pushed, still = t }: Walk, hours: number, r = RULES): Walk {
  const end = t + hours; let w: Walk = { t, walked, rested, pushed, still };
  for (;;) { const next = camped(w, r); if (!(next.t <= end + 1e-6)) return { ...w, t: Math.max(w.t, end) }; w = next; }
}
/** The long rests the party has had by the end of such hours: idled counts them too, but tells only of the last. */
export function slept(from: Walk, to: Walk, r = RULES) { let n = 0; if (to.rested !== from.rested) for (let w = camped(from, r); w.t <= to.t + 1e-6; w = camped(w, r)) n++; return n; }
/** So many hours at sea cost no stamina. With a crew the party are passengers and rest; without one they work the ship, so it is no rest, and one that had begun is broken off. */
export const sailed = (w: Walk, hours: number, crew: boolean, r = RULES): Walk => crew ? idled(w, hours, r) : { t: w.t + hours, walked: w.walked, rested: w.rested, pushed: w.pushed, still: w.t + hours };
/** The number of the next check of a worn out party: a Constitution save at DC 11 by the book, and 1 more with each. */
export const saveDC = (w: { pushed: number }, r = RULES) => +(r.dc + w.pushed * r.step).toFixed(2);
/** The saves a worn out party makes before it goes on for h hours: one for every full hour past a day of travel, however large the hexes. Those of the stretch it was on when it wore out are made then too. */
export const owed = (w: { walked: number; pushed: number }, h: number, r = RULES) => worn(w, r) ? Math.max(0, Math.floor(w.walked + h - r.day + .01) - w.pushed) : 0;
/** The end of a journey of these legs, in hours: straight on, with those saves once the party is worn out, or with a long rest whenever it is. */
export const walk = (w: Walk, legs: number[], rests: boolean, r = RULES): Walk => legs.reduce((w, h) => { const a = rests && worn(w, r) ? camped(w, r) : w; return { t: a.t + h, walked: a.walked + h, rested: a.rested, pushed: a.pushed + owed(a, h, r), still: a.t + h }; }, w);
