// What a journey means for the characters themselves: the rests they had, and the saves they made. While the party is on its way this is only noted. When it stops, whoever keeps the character sheets asks the GM once, for all of it.
// Both maps note it here, so that they always agree. No DOM.
import { saveDC, slept } from '../map/clock';
import type { Walk } from '../map/clock';
import type { Rules } from '../map/rules';

/** One thing that happened: so many rests of a kind, one after the other, or a save that everybody rolled. */
export type Due = { k: 'rest'; long: boolean; n: number } | { k: 'save'; dc: number };
/** Asks whether what was written is to be taken back from the sheets again. */
export type Back = () => Promise<void>;
/** Asks the GM about what has come together. Gives the way back, or nothing where nothing was written. Never fails. */
export type Offer = (due: Due[]) => Promise<Back | null>;

/** Notes it for one map, for as long as that is open. step: how many steps Undo can take back at that moment. */
export interface Tally {
  /** Hours without travel have gone by. short: they were a short rest, and nothing broke it off. */
  spent(from: Walk, to: Walk, short?: boolean): void;
  /** Everybody has rolled so many saves, and the party goes on. */
  saved(n: number, pushed: number): void;
  /** The party stands still. */
  stopped(step: number): void;
  /** That step is taken back on the map. */
  undone(step: number): void;
}
export function tally(offer: Offer, r: Rules): Tally {
  let due: Due[] = []; const asked = new Map<number, Promise<Back | null>>();
  return {
    // A short rest that completes a long one is that long one.
    spent(from, to, short = false) {
      const nights = slept(from, to, r), n = nights || +short, long = nights > 0, last = due.at(-1); if (!n) return;
      if (last?.k === 'rest' && last.long === long) due[due.length - 1] = { ...last, n: last.n + n }; else due.push({ k: 'rest', long, n });
    },
    saved(n, pushed) { for (let i = 0; i < n; i++) due.push({ k: 'save', dc: saveDC({ pushed: pushed + i }, r) }); },
    stopped(step) { if (!due.length) return; const all = due; due = []; asked.set(step, offer(all)); },
    undone(step) { const was = asked.get(step); asked.delete(step); void was?.then(back => back?.()); },
  };
}

/* ---------- what is to be written ---------- */
/** With this many levels of Exhaustion a character dies. */
export const DEADLY = 6;
/** failed: for each save, by its place among all that is due, who did not make it. */
export type Failed = ReadonlyMap<number, ReadonlySet<string>>;
/** One call for the sheets: a rest for everybody, or so many levels for some. */
export type Order = { rest: 'short' | 'long' } | { levels: number; who: string[] };
/** In the order it happened, for a long rest takes a level away again. Saves with no rest between them are written at once. */
export function ordersOf(due: Due[], failed: Failed): Order[] {
  const out: Order[] = []; let levels = new Map<string, number>();
  const put = () => { for (const n of new Set(levels.values())) out.push({ levels: Math.min(n, DEADLY), who: [...levels].filter(([, m]) => m === n).map(([who]) => who) }); levels = new Map(); };
  due.forEach((d, i) => { if (d.k === 'save') { for (const who of failed.get(i) ?? []) levels.set(who, (levels.get(who) ?? 0) + 1); return; } put(); for (let n = 0; n < d.n; n++) out.push({ rest: d.long ? 'long' : 'short' }); });
  put(); return out;
}
/** Whether that kills somebody who has so many levels now, on the way or at the end of it. */
export function dies(who: string, level: number, orders: Order[]): boolean {
  return orders.some(o => { if ('rest' in o) { if (o.rest === 'long') level = Math.max(0, level - 1); return false; } if (o.who.includes(who)) level += o.levels; return level >= DEADLY; });
}
